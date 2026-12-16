import { describe, expect, it, vi } from 'vitest'
import {
  apply,
  name,
  XQCIFY_FETCH_PATH,
  XQCIFY_RPC_ENDPOINT,
} from '../src/index.ts'
import type {
  ConnectionFetchRoute,
  DshCommandDefinition,
  DshContext,
  DshLlmRuntime,
} from '../src/types/dsh-ambient.d.ts'

function createHostHarness(options?: {
  llm?: DshLlmRuntime
  throwOnCommandRegister?: boolean
}) {
  const routes: ConnectionFetchRoute[] = []
  const commands: DshCommandDefinition[] = []
  const disposers: (() => void | Promise<void>)[] = []
  const routeDispose = vi.fn()
  const commandDispose = vi.fn()

  const ctx: DshContext = {
    llm: options?.llm,
    connection: {
      fetch: {
        register: (route) => {
          routes.push(route)
          return routeDispose
        },
      },
      rpc: {
        call: vi.fn(),
      },
    },
    commands: {
      register: (definition) => {
        if (options?.throwOnCommandRegister) {
          throw new Error('duplicate command')
        }
        commands.push(definition)
        return commandDispose
      },
    },
    get: ((service: keyof DshContext) => ctx[service]) as DshContext['get'],
    effect: (callback) => {
      const cleanup = callback()
      if (typeof cleanup === 'function') disposers.push(cleanup)
      return () => {}
    },
    inject: (_deps, callback) => {
      callback(ctx)
      return () => {}
    },
  }

  return {
    ctx,
    routes,
    commands,
    routeDispose,
    commandDispose,
    disposeAll: async () => {
      for (const dispose of disposers) await dispose()
    },
  }
}

function createWorkingFlashLlm(outputText: string): DshLlmRuntime {
  return {
    listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
    listModels: async () => [
      { provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
    ],
    stream: () =>
      (async function* () {
        yield { type: 'text-delta', index: 0, text: outputText } as const
        yield { type: 'finish', reason: { kind: 'stop' } } as const
      })(),
  }
}

describe('Host plugin (src/index.ts)', () => {
  it('exports Cordis name "xqcify" and registers POST /api/xqcify/rewrite + /xqcify command', async () => {
    expect(name).toBe('xqcify')
    const harness = createHostHarness({
      llm: createWorkingFlashLlm('兄弟们，快把首页性能拉满！'),
    })

    apply(harness.ctx)

    expect(harness.routes).toHaveLength(1)
    expect(harness.routes[0]?.path).toBe(XQCIFY_FETCH_PATH)
    expect(harness.routes[0]?.methods).toEqual(['POST'])
    expect(harness.commands).toHaveLength(1)
    expect(harness.commands[0]?.name).toBe('xqcify')

    await harness.disposeAll()
    expect(harness.routeDispose).toHaveBeenCalledOnce()
    expect(harness.commandDispose).toHaveBeenCalledOnce()
  })

  it('handles HTTP validation, bad envelopes, Flash success, and Flash errors on /api/xqcify/rewrite', async () => {
    const harness = createHostHarness({
      llm: createWorkingFlashLlm('Chat, fix the cache invalidation bug asap!'),
    })
    apply(harness.ctx)
    const route = harness.routes[0]!

    const getRes = await route.fetch(new Request('http://localhost/api/xqcify/rewrite', { method: 'GET' }))
    expect(getRes.status).toBe(405)

    const textRes = await route.fetch(
      new Request('http://localhost/api/xqcify/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: 'hello',
      }),
    )
    expect(textRes.status).toBe(415)

    const badJsonRes = await route.fetch(
      new Request('http://localhost/api/xqcify/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{not-json',
      }),
    )
    expect(badJsonRes.status).toBe(400)

    const badEnvelopeRes = await route.fetch(
      new Request('http://localhost/api/xqcify/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId: 'rpc-1', method: 'other', payload: {} }),
      }),
    )
    expect(badEnvelopeRes.status).toBe(200)
    expect(await badEnvelopeRes.json()).toEqual({
      type: 'server-response',
      rpcId: 'rpc-1',
      result: {
        ok: false,
        error: {
          code: 'gateway/bad-request',
          message: expect.stringContaining('Unexpected method'),
          details: {},
        },
      },
    })

    const okRes = await route.fetch(
      new Request('http://localhost/api/xqcify/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          type: 'client-request',
          rpcId: 'rpc-2',
          method: XQCIFY_RPC_ENDPOINT,
          payload: { prompt: 'Fix the cache invalidation bug', attempt: 1 },
        }),
      }),
    )
    expect(okRes.status).toBe(200)
    expect(await okRes.json()).toEqual({
      type: 'server-response',
      rpcId: 'rpc-2',
      result: {
        ok: true,
        value: {
          text: 'Chat, fix the cache invalidation bug asap!',
          provider: 'deepseek-official',
          model: 'deepseek-flash',
        },
      },
    })

    const emptyPromptRes = await route.fetch(
      new Request('http://localhost/api/xqcify/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: 'client-request',
          rpcId: 'rpc-3',
          method: XQCIFY_RPC_ENDPOINT,
          payload: { prompt: '   ' },
        }),
      }),
    )
    expect(await emptyPromptRes.json()).toEqual({
      type: 'server-response',
      rpcId: 'rpc-3',
      result: {
        ok: false,
        error: {
          code: 'xqcify/empty',
          message: expect.any(String),
          details: {},
        },
      },
    })
  })

  it('runs /xqcify host command via DeepSeek Flash (including --pure / --mix / --think flags) and survives duplicate command errors', async () => {
    const capturedCalls: { system?: string; maxTokens?: number }[] = []
    const llm: DshLlmRuntime = {
      listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
      listModels: async () => [
        { provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
      ],
      stream: (call) => {
        capturedCalls.push({ system: call.system, maxTokens: call.maxTokens })
        return (async function* () {
          yield { type: 'text-delta', index: 0, text: '兄弟们直接把这个 PR 合了！' } as const
          yield { type: 'finish', reason: { kind: 'stop' } } as const
        })()
      },
    }
    const harness = createHostHarness({ llm })
    apply(harness.ctx)
    const command = harness.commands[0]!

    expect(await command.handler({ rawInput: '帮我合并这个 PR' })).toEqual({
      kind: 'success',
      text: '兄弟们直接把这个 PR 合了！',
    })
    expect(capturedCalls[0]?.system).not.toContain('绝对不要中英混搭')
    expect(capturedCalls[0]?.maxTokens).toBe(1024)

    expect(await command.handler({ rawInput: '--pure --think 帮我合并这个 PR' })).toEqual({
      kind: 'success',
      text: '兄弟们直接把这个 PR 合了！',
    })
    expect(capturedCalls[1]?.system).toContain('绝对不要中英混搭')
    expect(capturedCalls[1]?.maxTokens).toBe(4096)

    expect(await command.handler({ rawInput: '   ' })).toMatchObject({ kind: 'error' })
    expect(await command.handler({ rawInput: '```js\n1\n```' })).toMatchObject({ kind: 'error' })

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const conflicting = createHostHarness({
      llm: createWorkingFlashLlm('ok'),
      throwOnCommandRegister: true,
    })
    expect(() => apply(conflicting.ctx)).not.toThrow()
    expect(conflicting.routes).toHaveLength(1)
    expect(warnSpy).toHaveBeenCalledOnce()
  })
})
