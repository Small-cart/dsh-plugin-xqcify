import { describe, expect, it, vi } from 'vitest'
import { resolveHostConfig } from '../src/host/config.ts'
import {
  DEFAULT_FLASH_MODEL_ID,
  FlashRewriteError,
  resolveFlashCandidates,
  rewriteWithDeepSeekFlash,
} from '../src/host/flash-rewriter.ts'
import type {
  DshLlmCallConfig,
  DshLlmGenerateOptions,
  DshLlmModelInfo,
  DshLlmProviderInfo,
  DshLlmResolvedModelInfo,
  DshLlmRuntime,
  DshLlmStreamChunk,
} from '../src/types/dsh-ambient.d.ts'

async function* chunksOf(chunks: readonly DshLlmStreamChunk[]): AsyncIterable<DshLlmStreamChunk> {
  for (const chunk of chunks) {
    yield chunk
  }
}

function makeLlmError(message: string, code: string, status?: number): Error & { code: string; status?: number } {
  const err = new Error(message) as Error & { code: string; status?: number }
  err.code = code
  if (status !== undefined) err.status = status
  return err
}

function createMockLlm(options: {
  providers: DshLlmProviderInfo[]
  modelsByProvider: Record<string, DshLlmModelInfo[] | Error>
  reasoningEfforts?: readonly { readonly id: string; readonly name: string }[]
  onStream: (call: DshLlmGenerateOptions) => AsyncIterable<DshLlmStreamChunk>
  omitPrepareCall?: boolean
}): { llm: DshLlmRuntime; calls: DshLlmGenerateOptions[] } {
  const calls: DshLlmGenerateOptions[] = []
  const llm: DshLlmRuntime = {
    listProviders: () => options.providers,
    listModels: async (provider) => {
      const entry = options.modelsByProvider[provider]
      if (entry instanceof Error) throw entry
      return entry ?? []
    },
    stream: (call) => {
      calls.push(call)
      return options.onStream(call)
    },
    ...(options.omitPrepareCall
      ? {}
      : {
          prepareCall: async (
            config: DshLlmCallConfig,
            _signal?: AbortSignal,
            configure?: (controls: DshLlmCallConfig, model: DshLlmResolvedModelInfo) => DshLlmCallConfig,
          ) => {
            const resolvedModel: DshLlmResolvedModelInfo = {
              provider: config.provider,
              id: config.model,
              name: 'DeepSeek-V4.1-Flash',
              ...(options.reasoningEfforts === undefined
                ? {}
                : { reasoning: { efforts: options.reasoningEfforts, defaultEffort: 'medium' } }),
            }
            const nextConfig = configure ? configure(config, resolvedModel) : config
            return {
              config: nextConfig,
              stream: (call: DshLlmGenerateOptions) => {
                if (
                  call.provider !== nextConfig.provider ||
                  call.model !== nextConfig.model ||
                  call.maxTokens !== nextConfig.maxTokens ||
                  call.temperature !== nextConfig.temperature ||
                  call.reasoningEffort !== nextConfig.reasoningEffort
                ) {
                  throw makeLlmError(
                    'prepared LLM call config changed before adapter dispatch',
                    'INVALID_PREPARED_CALL',
                  )
                }
                calls.push(call)
                return options.onStream(call)
              },
            }
          },
        }),
  }
  return { llm, calls }
}

describe('resolveFlashCandidates', () => {
  it('orders deepseek-account before deepseek-official and third-party DeepSeek Flash providers', async () => {
    const { llm } = createMockLlm({
      providers: [
        { id: 'openrouter', name: 'OpenRouter' },
        { id: 'deepseek-official', name: 'DeepSeek API' },
        { id: 'deepseek-account', name: 'DeepSeek Account' },
      ],
      modelsByProvider: {
        openrouter: [{ provider: 'openrouter', id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek Flash' }],
        'deepseek-official': [
          { provider: 'deepseek-official', id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
          { provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
        ],
        'deepseek-account': [
          { provider: 'deepseek-account', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
        ],
      },
      onStream: () => chunksOf([]),
    })

    const candidates = await resolveFlashCandidates(llm, { provider: undefined, model: undefined })
    expect(candidates).toEqual([
      { provider: 'deepseek-account', model: DEFAULT_FLASH_MODEL_ID },
      { provider: 'deepseek-official', model: DEFAULT_FLASH_MODEL_ID },
      { provider: 'openrouter', model: 'deepseek/deepseek-v4.1-flash' },
    ])
  })

  it('continues past catalog errors and respects explicit provider/model overrides', async () => {
    const { llm } = createMockLlm({
      providers: [
        { id: 'deepseek-account', name: 'DeepSeek Account' },
        { id: 'custom-ds', name: 'Custom DeepSeek' },
      ],
      modelsByProvider: {
        'deepseek-account': new Error('catalog offline'),
        'custom-ds': [{ provider: 'custom-ds', id: 'ds-flash-v4', name: 'DeepSeek Flash Custom' }],
      },
      onStream: () => chunksOf([]),
    })

    const auto = await resolveFlashCandidates(llm, { provider: undefined, model: undefined })
    expect(auto).toEqual([
      { provider: 'custom-ds', model: 'ds-flash-v4' },
      { provider: 'deepseek-account', model: DEFAULT_FLASH_MODEL_ID },
    ])

    const pinned = await resolveFlashCandidates(llm, {
      provider: 'custom-ds',
      model: 'my-flash-alias',
    })
    expect(pinned).toEqual([{ provider: 'custom-ds', model: 'my-flash-alias' }])
  })
})

describe('rewriteWithDeepSeekFlash', () => {
  const defaultConfig = resolveHostConfig(undefined)

  it('sets reasoningEffort="off" when supported and streams text-delta output', async () => {
    const { llm, calls } = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      reasoningEfforts: [
        { id: 'off', name: 'Off' },
        { id: 'medium', name: 'Medium' },
      ],
      onStream: () =>
        chunksOf([
          { type: 'block-start', index: 0, blockType: 'text' },
          { type: 'text-delta', index: 0, text: '兄弟们，' },
          { type: 'text-delta', index: 0, text: '赶紧把 `src/login.ts` 的报错修掉！' },
          { type: 'finish', reason: { kind: 'stop' } },
        ]),
    })

    const result = await rewriteWithDeepSeekFlash(
      llm,
      { prompt: '帮我修一下 `src/login.ts` 的报错' },
      defaultConfig,
    )

    expect(result).toEqual({
      text: '兄弟们，赶紧把 `src/login.ts` 的报错修掉！',
      provider: 'deepseek-official',
      model: 'deepseek-flash',
    })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.reasoningEffort).toBe('off')
    expect(calls[0]?.temperature).toBe(0.9)
    expect(calls[0]?.maxTokens).toBe(1024)
  })

  it('enables reasoningEffort, expands token budget, and ignores reasoning-delta when thinking=true', async () => {
    const { llm, calls } = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      reasoningEfforts: [
        { id: 'off', name: 'Off' },
        { id: 'medium', name: 'Medium' },
        { id: 'high', name: 'High' },
      ],
      onStream: () =>
        chunksOf([
          { type: 'reasoning-delta', index: 0, text: '先思考一下怎么组织 xQc 风格吐槽…' },
          { type: 'block-end', index: 0, block: { type: 'reasoning' } },
          { type: 'text-delta', index: 1, text: 'Okay, look, 把 `src/login.ts` 给我修干净，LOCK IN!' },
          { type: 'finish', reason: { kind: 'stop' } },
        ]),
    })

    const result = await rewriteWithDeepSeekFlash(
      llm,
      { prompt: '帮我修一下 `src/login.ts` 的报错', thinking: true },
      defaultConfig,
    )

    expect(result.text).toBe('Okay, look, 把 `src/login.ts` 给我修干净，LOCK IN!')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.reasoningEffort).toBe('medium')
    expect(calls[0]?.maxTokens).toBe(4096)
  })

  it('omits reasoningEffort when model does not advertise "off" and reads block-end fallback', async () => {
    const { llm, calls } = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      reasoningEfforts: [{ id: 'high', name: 'High' }],
      onStream: () =>
        chunksOf([
          { type: 'block-end', index: 0, block: { type: 'text', text: '"Chat, fix auth.ts right now, dud!"' } },
          { type: 'finish', reason: { kind: 'stop' } },
        ]),
    })

    const result = await rewriteWithDeepSeekFlash(llm, { prompt: 'fix auth.ts' }, defaultConfig)
    expect(result.text).toBe('Chat, fix auth.ts right now, dud!')
    expect(calls[0]?.reasoningEffort).toBeUndefined()
  })

  it('fails over from signed-out deepseek-account to deepseek-official automatically', async () => {
    const { llm, calls } = createMockLlm({
      providers: [
        { id: 'deepseek-account', name: 'DeepSeek Account' },
        { id: 'deepseek-official', name: 'DeepSeek API' },
      ],
      modelsByProvider: {
        'deepseek-account': [{ provider: 'deepseek-account', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      onStream: (call) => {
        if (call.provider === 'deepseek-account') {
          return chunksOf([
            {
              type: 'finish',
              reason: {
                kind: 'error',
                failure: { code: 'ACCOUNT_SIGN_IN_REQUIRED', message: 'Sign in to DeepSeek first' },
              },
            },
          ])
        }
        return chunksOf([
          { type: 'text-delta', index: 0, text: '哥们，这接口延迟直接给我干懵了，快去排查一下！' },
          { type: 'finish', reason: { kind: 'stop' } },
        ])
      },
    })

    const result = await rewriteWithDeepSeekFlash(llm, { prompt: '排查接口延迟' }, defaultConfig)
    expect(result.provider).toBe('deepseek-official')
    expect(result.model).toBe('deepseek-flash')
    expect(calls.map(c => c.provider)).toEqual(['deepseek-account', 'deepseek-official'])
  })

  it('maps missing credentials across all candidates to xqcify/auth', async () => {
    const { llm } = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek API' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      onStream: () => {
        throw makeLlmError('no api key', 'MISSING_CREDENTIAL')
      },
    })

    await expect(
      rewriteWithDeepSeekFlash(llm, { prompt: '优化构建速度' }, defaultConfig),
    ).rejects.toMatchObject({
      name: 'FlashRewriteError',
      code: 'xqcify/auth',
    })
  })

  it('rejects missing LLM service, missing Flash provider, and empty output with structured codes', async () => {
    await expect(
      rewriteWithDeepSeekFlash(undefined, { prompt: '优化构建速度' }, defaultConfig),
    ).rejects.toMatchObject({ code: 'xqcify/llm-unavailable' })

    const noFlash = createMockLlm({
      providers: [{ id: 'openai', name: 'OpenAI' }],
      modelsByProvider: {
        openai: [{ provider: 'openai', id: 'gpt-4.1', name: 'GPT-4.1' }],
      },
      onStream: () => chunksOf([]),
    })
    await expect(
      rewriteWithDeepSeekFlash(noFlash.llm, { prompt: '优化构建速度' }, defaultConfig),
    ).rejects.toMatchObject({ code: 'xqcify/no-flash-provider' })

    const emptyOut = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      onStream: () => chunksOf([{ type: 'text-delta', index: 0, text: '   ' }]),
    })
    await expect(
      rewriteWithDeepSeekFlash(emptyOut.llm, { prompt: '优化构建速度' }, defaultConfig),
    ).rejects.toMatchObject({ code: 'xqcify/empty-output' })
  })

  it('respects caller cancellation and request timeout', async () => {
    const preAborted = new AbortController()
    preAborted.abort()
    const streamSpy = vi.fn()
    const { llm } = createMockLlm({
      providers: [{ id: 'deepseek-official', name: 'DeepSeek' }],
      modelsByProvider: {
        'deepseek-official': [{ provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      },
      onStream: (call) => {
        streamSpy(call)
        return (async function* () {
          await new Promise<void>((_resolve, reject) => {
            call.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
          })
          yield { type: 'finish', reason: { kind: 'stop' } } as const
        })()
      },
    })

    await expect(
      rewriteWithDeepSeekFlash(llm, { prompt: 'hello world' }, defaultConfig, preAborted.signal),
    ).rejects.toBeInstanceOf(FlashRewriteError)
    expect(streamSpy).not.toHaveBeenCalled()

    const fastTimeout = { ...defaultConfig, timeoutMs: 25 }
    await expect(
      rewriteWithDeepSeekFlash(llm, { prompt: 'hello world' }, fastTimeout),
    ).rejects.toMatchObject({ code: 'xqcify/timeout' })
  })
})
