import {
  XQCIFY_RPC_CHANNEL,
  XQCIFY_RPC_ENDPOINT,
  type XqcifyRewriteRequest,
  type XqcifyRewriteResponse,
} from '../shared/validation.ts'
import type {
  ConnectionRpcResult,
  DshClientConnectionService,
  DshContext,
  DshShortcutsService,
  ShortcutBinding,
  ShortcutCommand,
  ShortcutProfile,
} from '../types/dsh-ambient.d.ts'
import { createValueStore, createXqcifyController, sameStringArray } from './controller.ts'
import { en, LOCALE_NAMESPACE, zh, type XqcifyLocaleKey } from './locales.ts'
import { XqcifyButton } from './XqcifyButton.tsx'

/** Cordis client plugin name. */
export const name = 'xqcify'

/** Required client services: composer UI slots, locale registry, and Host connection transport. */
export const inject = ['slots', 'locale', 'connection'] as const

const SHORTCUT_ID = 'xqcify.rewrite'
const NO_MIX_STORAGE_KEY = 'dsh-plugin-xqcify:no-mixed-language'
const THINKING_STORAGE_KEY = 'dsh-plugin-xqcify:thinking'

function readStoredFlag(key: string): boolean {
  try {
    if (typeof window === 'undefined' || window.localStorage === undefined) return false
    return window.localStorage.getItem(key) === '1'
  } catch (_storageError) {
    return false
  }
}

function writeStoredFlag(key: string, value: boolean): void {
  try {
    if (typeof window === 'undefined' || window.localStorage === undefined) return
    window.localStorage.setItem(key, value ? '1' : '0')
  } catch (_storageError) {
    // Ignore storage quota or privacy-mode errors; in-memory toggle still works.
  }
}

const PRIMARY_DEFAULTS: Readonly<Partial<Record<ShortcutProfile, ShortcutBinding>>> = {
  'desktop:windows': { code: 'KeyX', modifiers: ['primary', 'shift'] },
  'desktop:macos': { code: 'KeyX', modifiers: ['primary', 'shift'] },
  // DSH reserves primary+KeyX on desktop:linux; mirror xQcify's F9 fallback there.
  'desktop:linux': { code: 'F9', modifiers: ['primary', 'shift'] },
  'web:windows': { code: 'KeyX', modifiers: ['primary', 'shift'] },
  'web:macos': { code: 'KeyX', modifiers: ['primary', 'shift'] },
}

const FALLBACK_DEFAULTS: Readonly<Partial<Record<ShortcutProfile, ShortcutBinding>>> = {
  'desktop:windows': { code: 'F9', modifiers: ['primary', 'shift'] },
  'desktop:macos': { code: 'F9', modifiers: ['primary', 'shift'] },
  'desktop:linux': { code: 'F9', modifiers: ['primary', 'shift'] },
  'web:windows': { code: 'F9', modifiers: ['primary', 'shift'] },
  'web:macos': { code: 'F9', modifiers: ['primary', 'shift'] },
}

function registerShortcutWithFallback(
  shortcuts: DshShortcutsService,
  base: Omit<ShortcutCommand, 'defaults'>,
): () => void {
  for (const defaults of [PRIMARY_DEFAULTS, FALLBACK_DEFAULTS, {} as const]) {
    try {
      return shortcuts.register({ ...base, defaults })
    } catch (_error) {
      // Fall back to secondary shortcut or unbound command if another plugin already claimed the default.
    }
  }
  return () => {}
}

function isRewriteResponse(value: unknown): value is XqcifyRewriteResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { text?: unknown }).text === 'string' &&
    typeof (value as { provider?: unknown }).provider === 'string' &&
    typeof (value as { model?: unknown }).model === 'string'
  )
}

/**
 * Mount the xQcify composer toolbar button and optional keyboard shortcut in DeepSeek Harness Web & Desktop UI.
 * Every click invokes DeepSeek Flash on the Host over DSH's authenticated `ctx.connection` channel.
 */
export function apply(ctx: DshContext): void {
  const slots = ctx.slots
  const locale = ctx.locale
  const connection = ctx.connection as DshClientConnectionService | undefined
  if (slots === undefined || locale === undefined || connection?.rpc === undefined) return

  ctx.effect(() => locale.register(LOCALE_NAMESPACE, { zh, en }), 'xqcify: dictionaries')
  const t = locale.bind(LOCALE_NAMESPACE) as (key: XqcifyLocaleKey) => string

  const remoteRewrite = async (
    request: XqcifyRewriteRequest,
    signal: AbortSignal,
  ): Promise<ConnectionRpcResult<XqcifyRewriteResponse>> => {
    const raw = await connection.rpc.call(XQCIFY_RPC_CHANNEL, XQCIFY_RPC_ENDPOINT, request, signal)
    if (!raw.ok) return raw
    if (!isRewriteResponse(raw.value)) {
      return {
        ok: false,
        error: {
          code: 'xqcify/failed',
          message: 'Host returned an unexpected rewrite payload.',
          details: {},
        },
      }
    }
    return { ok: true, value: raw.value }
  }

  const noMixedLanguage = createValueStore<boolean>(readStoredFlag(NO_MIX_STORAGE_KEY))
  const toggleNoMixedLanguage = (): void => {
    const next = !noMixedLanguage.getSnapshot()
    noMixedLanguage.set(next)
    writeStoredFlag(NO_MIX_STORAGE_KEY, next)
  }

  const thinking = createValueStore<boolean>(readStoredFlag(THINKING_STORAGE_KEY))
  const toggleThinking = (): void => {
    const next = !thinking.getSnapshot()
    thinking.set(next)
    writeStoredFlag(THINKING_STORAGE_KEY, next)
  }

  const controller = createXqcifyController(remoteRewrite, {
    getNoMixedLanguage: () => noMixedLanguage.getSnapshot(),
    getThinking: () => thinking.getSnapshot(),
  })
  const shortcutKeys = createValueStore<readonly string[]>([], sameStringArray)
  ctx.effect(() => () => {
    controller.dispose()
    shortcutKeys.set([])
  }, 'xqcify: controller lifecycle')

  ctx.inject(['shortcuts'], (scope) => {
    const shortcuts = scope.shortcuts
    if (shortcuts === undefined) return

    const syncKeys = (): void => {
      const entry = shortcuts.catalog.getSnapshot().find(row => row.id === SHORTCUT_ID)
      shortcutKeys.set(entry?.keys ?? [])
    }

    scope.effect(() => registerShortcutWithFallback(shortcuts, {
      id: SHORTCUT_ID,
      label: () => t('shortcut.label'),
      aliases: ['xqcify', 'deepseek flash', 'rewrite prompt', 'xqc', '扩写', '改写'],
      regions: ['page', 'editable'],
      modals: [],
      resolve: (context) => {
        const trigger = controller.resolveTrigger(context)
        if (trigger === undefined) return { status: 'pass' }
        return { status: 'handled', run: trigger }
      },
    }), 'xqcify: shortcut')

    scope.effect(() => {
      syncKeys()
      const off = shortcuts.catalog.subscribe(syncKeys)
      return () => {
        off()
        shortcutKeys.set([])
      }
    }, 'xqcify: shortcut keys')
  })

  slots.inject('conversation.input.right', () => slots.register({
    name: 'conversation.input.right',
    id: 'xqcify',
    order: 10,
    locale: LOCALE_NAMESPACE,
    inject: (sessionId: string) => ({
      hooks: { shortcutKeys, noMixedLanguage, thinking },
      onToggleNoMixedLanguage: toggleNoMixedLanguage,
      onToggleThinking: toggleThinking,
      onRewrite: (
        input: Parameters<typeof controller.rewrite>[1],
        inputActions: Parameters<typeof controller.rewrite>[2],
      ) => controller.rewrite(sessionId, input, inputActions),
      onCancel: () => {
        controller.cancel(sessionId)
      },
      isRewritten: (draft: string) => controller.isRewritten(sessionId, draft),
      registerTrigger: (trigger: () => void) => controller.registerTrigger(sessionId, trigger),
    }),
  }, XqcifyButton))
}
