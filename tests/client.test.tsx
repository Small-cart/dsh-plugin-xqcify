// @vitest-environment jsdom
import React, { useSyncExternalStore } from 'react'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, inject, name } from '../src/client/index.ts'
import { createValueStore } from '../src/client/controller.ts'
import { XQCIFY_RPC_CHANNEL, XQCIFY_RPC_ENDPOINT } from '../src/shared/validation.ts'
import type {
  ConnectionRpcResult,
  DshContext,
  DshSlotRegistrationOptions,
  InputActions,
  InputState,
  ObservableSnapshot,
  ShortcutCatalogEntry,
  ShortcutCommand,
  SnapshotSelectorHook,
} from '../src/types/dsh-ambient.d.ts'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

function bindHook<T>(store: ObservableSnapshot<T>): SnapshotSelectorHook<T> {
  return (selector) => useSyncExternalStore(store.subscribe, () => selector(store.getSnapshot()))
}

interface MountedClientHarness {
  readonly inputStore: ReturnType<typeof createValueStore<InputState>>
  readonly insertText: ReturnType<typeof vi.fn>
  readonly persistDraft: ReturnType<typeof vi.fn>
  readonly rpcCall: ReturnType<typeof vi.fn>
  readonly shortcutCatalog: ReturnType<typeof createValueStore<readonly ShortcutCatalogEntry[]>>
  readonly registeredShortcuts: ShortcutCommand[]
  readonly renderButton: (sessionId?: string) => ReturnType<typeof render>
  readonly disposeAll: () => void
}

function createClientHarness(options?: {
  locale?: 'zh' | 'en'
  initialDraft?: string
  rpcImpl?: (
    channel: string,
    endpoint: string,
    payload: unknown,
    signal?: AbortSignal,
  ) => Promise<ConnectionRpcResult<unknown>>
  failKeyXShortcut?: boolean
}): MountedClientHarness {
  const dictionaries = new Map<string, Record<string, Record<string, string>>>()
  const activeLocale = options?.locale ?? 'zh'
  const disposers: (() => void)[] = []
  const registeredShortcuts: ShortcutCommand[] = []
  const shortcutCatalog = createValueStore<readonly ShortcutCatalogEntry[]>([
    { id: 'xqcify.rewrite', label: 'xQcify', keys: ['Ctrl', 'Shift', 'X'] },
  ])

  let slotRegistration:
    | {
        options: DshSlotRegistrationOptions
        Component: React.ComponentType<Record<string, unknown>>
      }
    | undefined

  const rpcCall = vi.fn(
    options?.rpcImpl ??
      (async () => ({
        ok: true as const,
        value: {
          text: '兄弟们，快把登录报错给我修掉！',
          provider: 'deepseek-account',
          model: 'deepseek-flash',
        },
      })),
  )

  const inputStore = createValueStore<InputState>({
    draft: options?.initialDraft ?? '帮我修一下登录报错',
    attachmentIds: [],
    draftRev: 1,
    phase: 'plain',
    occurrences: [],
    queue: [],
  })

  const insertText = vi.fn((text: string, span: { start: number; end: number; draftRev: number }) => {
    const current = inputStore.getSnapshot()
    if (span.draftRev !== current.draftRev) return false
    const nextDraft = current.draft.slice(0, span.start) + text + current.draft.slice(span.end)
    inputStore.set({
      ...current,
      draft: nextDraft,
      draftRev: current.draftRev + 1,
    })
    return true
  })

  const persistDraft = vi.fn()
  const inputActions: InputActions = {
    captureInsertion: () => ({
      start: 0,
      end: inputStore.getSnapshot().draft.length,
      draftRev: inputStore.getSnapshot().draftRev,
    }),
    insertText,
    setDraft: (text) => {
      const current = inputStore.getSnapshot()
      inputStore.set({ ...current, draft: text, draftRev: current.draftRev + 1 })
    },
    persistDraft,
    submit: vi.fn(),
  }

  const ctx: DshContext = {
    locale: {
      register: (ns, dicts) => {
        dictionaries.set(ns, dicts)
        return () => {
          dictionaries.delete(ns)
        }
      },
      bind: (ns) => (key) => dictionaries.get(ns)?.[activeLocale]?.[key] ?? key,
    },
    slots: {
      inject: (_slotName, factory) => {
        const res = factory()
        if (typeof res === 'function') disposers.push(res)
        return () => {}
      },
      register: (regOptions, component) => {
        slotRegistration = {
          options: regOptions,
          Component: component as React.ComponentType<Record<string, unknown>>,
        }
        return () => {
          slotRegistration = undefined
        }
      },
    },
    connection: {
      rpc: { call: rpcCall },
      fetch: { register: vi.fn(() => () => {}) },
    },
    shortcuts: {
      catalog: shortcutCatalog,
      register: (command) => {
        if (options?.failKeyXShortcut && command.defaults['desktop:windows']?.code === 'KeyX') {
          throw new Error('shortcut conflict on KeyX')
        }
        registeredShortcuts.push(command)
        return () => {}
      },
    },
    effect: (callback) => {
      const cleanupFn = callback()
      if (typeof cleanupFn === 'function') disposers.push(() => { void cleanupFn() })
      return () => {}
    },
    inject: (_deps, callback) => {
      callback(ctx)
      return () => {}
    },
  }

  apply(ctx)

  const renderButton = (sessionId = 'session-1') => {
    if (slotRegistration === undefined) {
      throw new Error('Slot was not registered')
    }
    const injected = slotRegistration.options.inject?.(sessionId) ?? {}
    const hooks = (injected.hooks ?? {}) as Record<string, ObservableSnapshot<unknown>>
    const { hooks: _ignored, ...restInjected } = injected
    const t = ctx.locale!.bind(slotRegistration.options.locale ?? 'xqcify')
    const Comp = slotRegistration.Component
    return render(
      <div data-conversation-session={sessionId}>
        <div data-composer-card="">
          <Comp
            sessionId={sessionId}
            useInput={bindHook(inputStore)}
            inputActions={inputActions}
            t={t}
            useShortcutKeys={bindHook(hooks.shortcutKeys as ObservableSnapshot<readonly string[]>)}
            useNoMixedLanguage={bindHook(hooks.noMixedLanguage as ObservableSnapshot<boolean>)}
            useThinking={bindHook(hooks.thinking as ObservableSnapshot<boolean>)}
            {...restInjected}
          />
        </div>
      </div>,
    )
  }

  return {
    inputStore,
    insertText,
    persistDraft,
    rpcCall,
    shortcutCatalog,
    registeredShortcuts,
    renderButton,
    disposeAll: () => {
      for (const dispose of disposers) dispose()
    },
  }
}

describe('Client plugin & XqcifyButton', () => {
  it('calls DeepSeek Flash on click, replaces draft via insertText CAS, and rerolls on second click', async () => {
    expect(name).toBe('xqcify')
    expect(inject).toEqual(['slots', 'locale', 'connection'])

    let resolveFirst!: (value: ConnectionRpcResult<unknown>) => void
    const firstPromise = new Promise<ConnectionRpcResult<unknown>>((resolve) => {
      resolveFirst = resolve
    })

    let callIndex = 0
    const harness = createClientHarness({
      initialDraft: '帮我修一下登录报错',
      rpcImpl: async () => {
        callIndex += 1
        if (callIndex === 1) return firstPromise
        return {
          ok: true,
          value: {
            text: '家人们谁懂啊，登录报错炸了，立马修好！',
            provider: 'deepseek-account',
            model: 'deepseek-flash',
          },
        }
      },
    })

    const view = harness.renderButton('sess-a')
    const button = view.container.querySelector('[data-xqcify-button]') as HTMLButtonElement
    expect(button.textContent).toContain('xQcify')

    // First click enters loading state immediately.
    fireEvent.click(button)
    expect(button.disabled).toBe(true)
    expect(button.textContent).toContain('改写中')
    expect(button.getAttribute('data-loading')).toBe('true')

    expect(harness.rpcCall).toHaveBeenCalledTimes(1)
    expect(harness.rpcCall).toHaveBeenLastCalledWith(
      XQCIFY_RPC_CHANNEL,
      XQCIFY_RPC_ENDPOINT,
      { prompt: '帮我修一下登录报错', attempt: 1, noMixedLanguage: false, thinking: false },
      expect.any(AbortSignal),
    )

    await act(async () => {
      resolveFirst({
        ok: true,
        value: {
          text: '兄弟们，这登录报错太离谱了，快给我修掉！',
          provider: 'deepseek-account',
          model: 'deepseek-flash',
        },
      })
      await firstPromise
    })

    await waitFor(() => expect(button.disabled).toBe(false))
    expect(harness.inputStore.getSnapshot().draft).toBe('兄弟们，这登录报错太离谱了，快给我修掉！')
    expect(harness.insertText).toHaveBeenCalledWith('兄弟们，这登录报错太离谱了，快给我修掉！', {
      start: 0,
      end: '帮我修一下登录报错'.length,
      draftRev: 1,
    })
    expect(harness.persistDraft).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('data-active')).toBe('true')

    // Second click on untouched rewritten draft triggers reroll with original + previous + attempt: 2.
    fireEvent.click(button)
    await waitFor(() => expect(harness.rpcCall).toHaveBeenCalledTimes(2))
    expect(harness.rpcCall).toHaveBeenLastCalledWith(
      XQCIFY_RPC_CHANNEL,
      XQCIFY_RPC_ENDPOINT,
      {
        prompt: '帮我修一下登录报错',
        previous: '兄弟们，这登录报错太离谱了，快给我修掉！',
        attempt: 2,
        noMixedLanguage: false,
        thinking: false,
      },
      expect.any(AbortSignal),
    )
    await waitFor(() =>
      expect(harness.inputStore.getSnapshot().draft).toBe('家人们谁懂啊，登录报错炸了，立马修好！'),
    )

    // Manual edit resets memory so the next click starts fresh at attempt: 1.
    act(() => {
      const current = harness.inputStore.getSnapshot()
      harness.inputStore.set({
        ...current,
        draft: '顺便把注册页也检查一下',
        draftRev: current.draftRev + 1,
      })
    })
    expect(button.getAttribute('data-active')).toBeNull()

    fireEvent.click(button)
    await waitFor(() => expect(harness.rpcCall).toHaveBeenCalledTimes(3))
    expect(harness.rpcCall).toHaveBeenLastCalledWith(
      XQCIFY_RPC_CHANNEL,
      XQCIFY_RPC_ENDPOINT,
      { prompt: '顺便把注册页也检查一下', attempt: 1, noMixedLanguage: false, thinking: false },
      expect.any(AbortSignal),
    )

    harness.disposeAll()
  })

  it('aborts stale draft replacement when user edits while DeepSeek Flash is generating', async () => {
    let resolveRpc!: (value: ConnectionRpcResult<unknown>) => void
    const harness = createClientHarness({
      initialDraft: '帮我优化打包体积',
      rpcImpl: () =>
        new Promise<ConnectionRpcResult<unknown>>((resolve) => {
          resolveRpc = resolve
        }),
    })

    const view = harness.renderButton('sess-stale')
    const button = view.container.querySelector('[data-xqcify-button]') as HTMLButtonElement
    fireEvent.click(button)

    // User types while DeepSeek Flash is still streaming.
    act(() => {
      const current = harness.inputStore.getSnapshot()
      harness.inputStore.set({
        ...current,
        draft: '帮我优化打包体积顺便升级 vite',
        draftRev: current.draftRev + 1,
      })
    })

    await act(async () => {
      resolveRpc({
        ok: true,
        value: { text: '兄弟们打包体积太大了！', provider: 'deepseek-official', model: 'deepseek-flash' },
      })
    })

    await waitFor(() => expect(button.textContent).toContain('草稿已变动'))
    expect(harness.inputStore.getSnapshot().draft).toBe('帮我优化打包体积顺便升级 vite')
    expect(harness.persistDraft).not.toHaveBeenCalled()
  })

  it('validates empty/rich-content drafts locally and maps Flash RPC error codes to localized flashes', async () => {
    const harness = createClientHarness({ initialDraft: '   ' })
    const view = harness.renderButton('sess-val')
    const button = view.container.querySelector('[data-xqcify-button]') as HTMLButtonElement

    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toContain('先输入需求'))
    expect(harness.rpcCall).not.toHaveBeenCalled()

    act(() => {
      const cur = harness.inputStore.getSnapshot()
      harness.inputStore.set({
        ...cur,
        draft: '看这个 ```ts\n1\n```',
        draftRev: cur.draftRev + 1,
      })
    })
    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toContain('请用纯文本'))
    expect(harness.rpcCall).not.toHaveBeenCalled()

    // Test auth error mapping + tooltip detail.
    act(() => {
      const cur = harness.inputStore.getSnapshot()
      harness.inputStore.set({ ...cur, draft: '修一下缓存', draftRev: cur.draftRev + 1 })
    })
    harness.rpcCall.mockResolvedValueOnce({
      ok: false,
      error: { code: 'xqcify/auth', message: 'Sign in required', details: {} },
    })
    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toContain('Flash 未登录'))
    const tooltip = view.container.querySelector('[data-mock-tooltip="true"]')
    expect(tooltip?.getAttribute('data-tooltip-label')).toContain('Sign in required')

    // Test missing Flash provider error mapping.
    harness.rpcCall.mockResolvedValueOnce({
      ok: false,
      error: { code: 'xqcify/no-flash-provider', message: 'No provider', details: {} },
    })
    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toContain('未配置 Flash'))
  })

  it('aborts in-flight Flash request on unmount and supports shortcut fallback + routing', async () => {
    let capturedSignal: AbortSignal | undefined
    const harness = createClientHarness({
      initialDraft: '重构设置页',
      failKeyXShortcut: true,
      rpcImpl: (_ch, _ep, _payload, signal) => {
        capturedSignal = signal
        return new Promise<ConnectionRpcResult<unknown>>(() => {})
      },
    })

    // Conflicting KeyX fell back cleanly to F9.
    expect(harness.registeredShortcuts).toHaveLength(1)
    const shortcut = harness.registeredShortcuts[0]!
    expect(shortcut.defaults['desktop:windows']?.code).toBe('F9')

    const view = harness.renderButton('sess-shortcut')
    const composer = view.container.querySelector('[data-composer-card]')!

    // Shortcut ignores non-composer editable inputs.
    const outsideInput = document.createElement('input')
    document.body.appendChild(outsideInput)
    expect(
      shortcut.resolve({ region: 'editable', modal: null, target: outsideInput }),
    ).toEqual({ status: 'pass' })
    outsideInput.remove()

    // Shortcut triggers rewrite when focused inside composer.
    const resolved = shortcut.resolve({ region: 'editable', modal: null, target: composer })
    expect(resolved.status).toBe('handled')
    if (resolved.status === 'handled') {
      act(() => resolved.run())
    }
    expect(capturedSignal).toBeDefined()
    expect(capturedSignal?.aborted).toBe(false)

    // Unmounting aborts the in-flight request.
    view.unmount()
    expect(capturedSignal?.aborted).toBe(true)
  })

  it('toggles no-mixed-language mode, persists to localStorage, and forwards noMixedLanguage=true to Host RPC', async () => {
    const harness = createClientHarness({ initialDraft: '帮我优化打包速度' })
    const view = harness.renderButton('sess-nomix')
    const mainBtn = view.container.querySelector('[data-xqcify-button]') as HTMLButtonElement
    const toggleBtn = view.container.querySelector('[data-xqcify-no-mix-toggle]') as HTMLButtonElement
    const thinkingBtn = view.container.querySelector('[data-xqcify-thinking-toggle]') as HTMLButtonElement

    expect(toggleBtn.textContent).toBe('中英')
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false')
    expect(thinkingBtn.textContent).toBe('思考')
    expect(thinkingBtn.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(toggleBtn)
    fireEvent.click(thinkingBtn)
    expect(toggleBtn.textContent).toBe('不混搭')
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true')
    expect(toggleBtn.getAttribute('data-pressed')).toBe('true')
    expect(thinkingBtn.getAttribute('aria-pressed')).toBe('true')
    expect(thinkingBtn.getAttribute('data-pressed')).toBe('true')
    expect(window.localStorage.getItem('dsh-plugin-xqcify:no-mixed-language')).toBe('1')
    expect(window.localStorage.getItem('dsh-plugin-xqcify:thinking')).toBe('1')

    fireEvent.click(mainBtn)
    await waitFor(() => expect(harness.rpcCall).toHaveBeenCalledTimes(1))
    expect(harness.rpcCall).toHaveBeenLastCalledWith(
      XQCIFY_RPC_CHANNEL,
      XQCIFY_RPC_ENDPOINT,
      { prompt: '帮我优化打包速度', attempt: 1, noMixedLanguage: true, thinking: true },
      expect.any(AbortSignal),
    )

    // New activation reads both persisted toggle states from localStorage.
    view.unmount()
    harness.disposeAll()

    const restored = createClientHarness({ initialDraft: '继续优化首页' })
    const restoredView = restored.renderButton('sess-nomix-2')
    const restoredToggle = restoredView.container.querySelector(
      '[data-xqcify-no-mix-toggle]',
    ) as HTMLButtonElement
    const restoredThinking = restoredView.container.querySelector(
      '[data-xqcify-thinking-toggle]',
    ) as HTMLButtonElement
    expect(restoredToggle.textContent).toBe('不混搭')
    expect(restoredToggle.getAttribute('aria-pressed')).toBe('true')
    expect(restoredThinking.getAttribute('aria-pressed')).toBe('true')
    restored.disposeAll()
  })
})
