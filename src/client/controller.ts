import {
  validatePlainPrompt,
  type XqcifyRewriteRequest,
  type XqcifyRewriteResponse,
} from '../shared/validation.ts'
import type {
  ConnectionRpcResult,
  InputActions,
  InputState,
  ObservableSnapshot,
  ShortcutContext,
} from '../types/dsh-ambient.d.ts'
import type { XqcifyLocaleKey } from './locales.ts'

export interface ValueStore<T> extends ObservableSnapshot<T> {
  set(value: T): void
}

/** Minimal observable store compatible with DSH slot hook binding. */
export function createValueStore<T>(initial: T, equal: (a: T, b: T) => boolean = Object.is): ValueStore<T> {
  let current = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => current,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set: (value) => {
      if (equal(current, value)) return
      current = value
      for (const listener of [...listeners]) listener()
    },
  }
}

export function sameStringArray(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

export type XqcifyFlashKey = Extract<XqcifyLocaleKey, `flash.${string}`>

export type RewriteAttemptOutcome =
  | { readonly ok: true; readonly output: string; readonly rerolled: boolean; readonly provider: string; readonly model: string }
  | { readonly ok: false; readonly cancelled: true }
  | { readonly ok: false; readonly cancelled?: false; readonly flashKey: XqcifyFlashKey; readonly detail?: string }

export type RemoteFlashRewrite = (
  request: XqcifyRewriteRequest,
  signal: AbortSignal,
) => Promise<ConnectionRpcResult<XqcifyRewriteResponse>>

interface SessionDraftMemory {
  original: string
  previous: string
  attempt: number
}

export interface XqcifyController {
  /** Call DeepSeek Flash on Host and replace the session's draft as one undoable editor step. */
  rewrite(sessionId: string, input: InputState, inputActions: InputActions): Promise<RewriteAttemptOutcome>
  /** Abort any in-flight DeepSeek Flash request for one session (e.g. on unmount or switch). */
  cancel(sessionId: string): void
  /** Whether the session's current draft matches its most recent DeepSeek Flash output. */
  isRewritten(sessionId: string, draft: string): boolean
  /** Bind a mounted composer's live rewrite callback for shortcut dispatch. */
  registerTrigger(sessionId: string, trigger: () => void): () => void
  /** Resolve the composer trigger targeted by a keyboard shortcut context. */
  resolveTrigger(context: ShortcutContext): (() => void) | undefined
  /** Abort all in-flight requests and clear session state on plugin unload. */
  dispose(): void
}

function flashKeyForErrorCode(code: string): XqcifyFlashKey {
  switch (code) {
    case 'xqcify/empty':
      return 'flash.empty'
    case 'xqcify/plain-text-only':
      return 'flash.plainText'
    case 'xqcify/no-flash-provider':
    case 'xqcify/llm-unavailable':
      return 'flash.noFlash'
    case 'xqcify/auth':
      return 'flash.auth'
    case 'xqcify/timeout':
      return 'flash.timeout'
    default:
      return 'flash.failed'
  }
}

export interface XqcifyControllerOptions {
  /** Read the live no-mixed-language switch state for each rewrite request. */
  readonly getNoMixedLanguage?: () => boolean
  /** Read the live DeepSeek Flash thinking-mode switch state for each rewrite request. */
  readonly getThinking?: () => boolean
}

/**
 * Per-plugin-activation controller owning async DeepSeek Flash requests, reroll history,
 * stale-draft revision checks, and shortcut target routing.
 */
export function createXqcifyController(
  remoteRewrite: RemoteFlashRewrite,
  options?: XqcifyControllerOptions,
): XqcifyController {
  const memory = new Map<string, SessionDraftMemory>()
  const triggers = new Map<string, () => void>()
  const inFlight = new Map<string, AbortController>()

  const cancel = (sessionId: string): void => {
    const active = inFlight.get(sessionId)
    if (active === undefined) return
    inFlight.delete(sessionId)
    active.abort()
  }

  return {
    async rewrite(sessionId, input, inputActions) {
      if (inFlight.has(sessionId)) {
        return { ok: false, cancelled: true }
      }
      if (input.phase !== 'plain' || input.occurrences.length > 0) {
        return { ok: false, flashKey: 'flash.plainText' }
      }

      const raw = input.draft
      const trimmed = raw.trim()
      const memo = memory.get(sessionId)
      const repeat = memo !== undefined && trimmed.length > 0 && trimmed === memo.previous
      const candidate = repeat ? memo.original : raw
      const attempt = repeat ? memo.attempt + 1 : 1

      const checked = validatePlainPrompt(candidate)
      if (!checked.ok) {
        return {
          ok: false,
          flashKey: checked.reason === 'empty' ? 'flash.empty' : 'flash.plainText',
        }
      }

      const startRev = input.draftRev
      const startLength = raw.length
      const controller = new AbortController()
      inFlight.set(sessionId, controller)

      try {
        const noMixedLanguage = options?.getNoMixedLanguage?.() ?? false
        const thinking = options?.getThinking?.() ?? false
        const result = await remoteRewrite(
          {
            prompt: checked.body,
            ...(repeat ? { previous: memo.previous } : {}),
            attempt,
            noMixedLanguage,
            thinking,
          },
          controller.signal,
        )

        if (controller.signal.aborted) {
          return { ok: false, cancelled: true }
        }

        if (!result.ok) {
          if (result.error.code === 'xqcify/cancelled' || result.error.code === 'gateway/cancelled') {
            return { ok: false, cancelled: true }
          }
          return {
            ok: false,
            flashKey: flashKeyForErrorCode(result.error.code),
            detail: result.error.message,
          }
        }

        const output = result.value.text
        // insertText checks draftRev CAS and detectLength bounds:
        // - records PASTE_TAG so Ctrl+Z cleanly restores the original draft;
        // - refuses without clobbering if the user edited the draft while Flash was generating
        //   or if an atomic QuoteNode makes detectLength < startLength.
        const applied = inputActions.insertText(output, {
          start: 0,
          end: startLength,
          draftRev: startRev,
        })
        if (!applied) {
          return { ok: false, flashKey: 'flash.stale' }
        }

        memory.set(sessionId, { original: checked.body, previous: output, attempt })
        inputActions.persistDraft()
        return {
          ok: true,
          output,
          rerolled: repeat,
          provider: result.value.provider,
          model: result.value.model,
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return { ok: false, cancelled: true }
        }
        return {
          ok: false,
          flashKey: 'flash.failed',
          detail: error instanceof Error ? error.message : String(error),
        }
      } finally {
        if (inFlight.get(sessionId) === controller) {
          inFlight.delete(sessionId)
        }
      }
    },

    cancel,

    isRewritten(sessionId, draft) {
      const memo = memory.get(sessionId)
      if (memo === undefined) return false
      const trimmed = draft.trim()
      return trimmed.length > 0 && trimmed === memo.previous
    },

    registerTrigger(sessionId, trigger) {
      triggers.set(sessionId, trigger)
      return () => {
        if (triggers.get(sessionId) === trigger) triggers.delete(sessionId)
        cancel(sessionId)
      }
    },

    resolveTrigger(context) {
      if (context.modal !== null) return undefined
      const target = context.target
      const inComposer = target !== null && target.closest?.('[data-composer-card]') !== null
      if (context.region === 'editable' && !inComposer) return undefined

      const sessionEl = target?.closest?.('[data-conversation-session]')
      const targetedId = sessionEl?.getAttribute('data-conversation-session') ?? undefined
      if (targetedId !== undefined) {
        const matched = triggers.get(targetedId)
        if (matched !== undefined) return matched
      }

      if (triggers.size === 1) {
        for (const trigger of triggers.values()) return trigger
      }

      if (typeof document !== 'undefined') {
        const visible = document.querySelectorAll('[data-conversation-session]')
        for (const node of visible) {
          const id = node.getAttribute('data-conversation-session')
          if (id !== null) {
            const matched = triggers.get(id)
            if (matched !== undefined) return matched
          }
        }
      }

      return undefined
    },

    dispose() {
      for (const controller of inFlight.values()) controller.abort()
      inFlight.clear()
      memory.clear()
      triggers.clear()
    },
  }
}
