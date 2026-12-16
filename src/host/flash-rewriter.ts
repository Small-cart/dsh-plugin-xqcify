/** DeepSeek Flash route resolution and one-shot streaming execution over DSH ctx.llm. */

import { buildXqcFlashPrompt } from '../shared/prompt.ts'
import {
  sanitizeRewrittenOutput,
  validatePlainPrompt,
  type XqcifyRewriteRequest,
  type XqcifyRewriteResponse,
} from '../shared/validation.ts'
import type {
  DshLlmGenerateOptions,
  DshLlmModelInfo,
  DshLlmProviderInfo,
  DshLlmResolvedModelInfo,
  DshLlmRuntime,
  DshLlmStreamChunk,
} from '../types/dsh-ambient.d.ts'
import type { ResolvedXqcifyHostConfig } from './config.ts'

/** Canonical DeepSeek Flash model id in DeepSeek Harness (`DeepSeek-V4.1-Flash`). */
export const DEFAULT_FLASH_MODEL_ID = 'deepseek-flash'

const PREFERRED_PROVIDERS = ['deepseek-account', 'deepseek-official'] as const
const EXACT_FLASH_ALIAS_RE = /^deepseek[-_./]?v?\d*(?:\.\d+)?[-_.]?flash$/i
const LOOSE_DEEPSEEK_FLASH_RE = /deepseek.*flash/i
const FLASH_NAME_RE = /\bflash\b/i

export type FlashRewriteErrorCode =
  | 'xqcify/empty'
  | 'xqcify/plain-text-only'
  | 'xqcify/llm-unavailable'
  | 'xqcify/no-flash-provider'
  | 'xqcify/auth'
  | 'xqcify/timeout'
  | 'xqcify/cancelled'
  | 'xqcify/empty-output'
  | 'xqcify/failed'

export class FlashRewriteError extends Error {
  readonly code: FlashRewriteErrorCode

  constructor(code: FlashRewriteErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'FlashRewriteError'
    this.code = code
  }
}

export interface FlashRouteCandidate {
  readonly provider: string
  readonly model: string
}

function providerRank(provider: DshLlmProviderInfo): number {
  const preferredIndex = PREFERRED_PROVIDERS.indexOf(provider.id as (typeof PREFERRED_PROVIDERS)[number])
  if (preferredIndex >= 0) return preferredIndex
  const idLower = provider.id.toLowerCase()
  const nameLower = provider.name.toLowerCase()
  if (idLower.includes('deepseek') || nameLower.includes('deepseek')) return PREFERRED_PROVIDERS.length
  return PREFERRED_PROVIDERS.length + 1
}

function isDeepSeekProvider(provider: DshLlmProviderInfo): boolean {
  const idLower = provider.id.toLowerCase()
  const nameLower = provider.name.toLowerCase()
  return idLower.includes('deepseek') || nameLower.includes('deepseek')
}

function pickFlashModel(
  provider: DshLlmProviderInfo,
  models: readonly DshLlmModelInfo[],
  explicitModel: string | undefined,
): string | undefined {
  if (explicitModel !== undefined) {
    const exact = models.find(m => m.id === explicitModel)
    return exact?.id
  }

  const canonical = models.find(m => m.id === DEFAULT_FLASH_MODEL_ID)
  if (canonical !== undefined) return canonical.id

  const alias = models.find(m => EXACT_FLASH_ALIAS_RE.test(m.id))
  if (alias !== undefined) return alias.id

  const loose = models.find(m => LOOSE_DEEPSEEK_FLASH_RE.test(m.id) || LOOSE_DEEPSEEK_FLASH_RE.test(m.name))
  if (loose !== undefined) return loose.id

  if (isDeepSeekProvider(provider)) {
    const providerFlash = models.find(m => FLASH_NAME_RE.test(m.id) || FLASH_NAME_RE.test(m.name))
    if (providerFlash !== undefined) return providerFlash.id
  }

  return undefined
}

/**
 * Discover candidate `(provider, model)` routes for DeepSeek Flash in priority order.
 * Prefers `deepseek-account`, then `deepseek-official`, then any other provider advertising a DeepSeek Flash model.
 */
export async function resolveFlashCandidates(
  llm: DshLlmRuntime,
  config: Pick<ResolvedXqcifyHostConfig, 'provider' | 'model'>,
): Promise<readonly FlashRouteCandidate[]> {
  const registered = llm.listProviders()
  if (registered.length === 0) return []

  if (config.provider !== undefined) {
    const match = registered.find(p => p.id === config.provider)
    if (match === undefined) return []
    if (config.model !== undefined) {
      return [{ provider: match.id, model: config.model }]
    }
    try {
      const models = await llm.listModels(match.id)
      const picked = pickFlashModel(match, models, undefined)
      if (picked !== undefined) return [{ provider: match.id, model: picked }]
    } catch (_catalogError) {
      // Fall through to direct canonical Flash attempt on explicitly configured provider.
    }
    return [{ provider: match.id, model: DEFAULT_FLASH_MODEL_ID }]
  }

  const ordered = [...registered].sort((left, right) => providerRank(left) - providerRank(right))
  const candidates: FlashRouteCandidate[] = []
  const seen = new Set<string>()
  const addCandidate = (provider: string, model: string): void => {
    const key = `${provider}\0${model}`
    if (seen.has(key)) return
    seen.add(key)
    candidates.push({ provider, model })
  }

  for (const provider of ordered) {
    try {
      const models = await llm.listModels(provider.id)
      const picked = pickFlashModel(provider, models, config.model)
      if (picked !== undefined) {
        addCandidate(provider.id, picked)
      }
    } catch (_catalogError) {
      // A temporarily unavailable or signed-out provider must not block checking fallback DeepSeek routes.
    }
  }

  // If a built-in DeepSeek provider is registered but its catalog did not advertise models yet,
  // still allow probing the canonical `deepseek-flash` id as a last-resort candidate.
  for (const preferred of PREFERRED_PROVIDERS) {
    if (registered.some(p => p.id === preferred)) {
      addCandidate(preferred, config.model ?? DEFAULT_FLASH_MODEL_ID)
    }
  }

  return candidates
}

function errorCodeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if ('code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code
  }
  if ('failure' in error) {
    const failure = (error as { failure?: unknown }).failure
    if (typeof failure === 'object' && failure !== null && 'code' in failure) {
      const code = (failure as { code?: unknown }).code
      if (typeof code === 'string') return code
    }
  }
  return undefined
}

function errorStatusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if ('status' in error && typeof (error as { status?: unknown }).status === 'number') {
    return (error as { status: number }).status
  }
  if ('failure' in error) {
    const failure = (error as { failure?: unknown }).failure
    if (typeof failure === 'object' && failure !== null && 'status' in failure) {
      const status = (failure as { status?: unknown }).status
      if (typeof status === 'number') return status
    }
  }
  return undefined
}

function isAuthLikeFailure(error: unknown): boolean {
  const code = errorCodeOf(error)?.toUpperCase()
  const status = errorStatusOf(error)
  if (status === 401 || status === 403) return true
  if (code === undefined) return false
  return (
    code === 'MISSING_CREDENTIAL' ||
    code === 'INVALID_CREDENTIAL' ||
    code === 'NO_CREDENTIAL_STORE' ||
    code === 'ACCOUNT_SIGN_IN_REQUIRED' ||
    code === 'ACCOUNT_TOKEN_INVALID' ||
    code === 'AUTH' ||
    code === 'UNAUTHENTICATED' ||
    code === 'UNAUTHORIZED' ||
    code === 'NOT_SIGNED_IN'
  )
}

function isFailoverCandidateError(error: unknown): boolean {
  if (isAuthLikeFailure(error)) return true
  const code = errorCodeOf(error)?.toUpperCase()
  return (
    code === 'NO_ADAPTER' ||
    code === 'UNKNOWN_MODEL' ||
    code === 'MODEL_UNSUPPORTED' ||
    code === 'UNSUPPORTED_MODEL' ||
    code === 'MODEL_NOT_FOUND'
  )
}

async function consumeTextStream(
  stream: AsyncIterable<DshLlmStreamChunk>,
  signal: AbortSignal,
): Promise<string> {
  let streamedDeltas = ''
  let completedBlocks = ''
  let finishReason: Extract<DshLlmStreamChunk, { type: 'finish' }>['reason'] | undefined

  for await (const chunk of stream) {
    signal.throwIfAborted()
    if (chunk.type === 'text-delta') {
      streamedDeltas += chunk.text
    } else if (chunk.type === 'block-end' && chunk.block.type === 'text') {
      completedBlocks += chunk.block.text
    } else if (chunk.type === 'finish') {
      finishReason = chunk.reason
    }
  }

  signal.throwIfAborted()

  if (finishReason?.kind === 'error') {
    const err = new Error(finishReason.failure.message) as Error & { code?: string; status?: number }
    err.code = finishReason.failure.code
    if (finishReason.failure.status !== undefined) err.status = finishReason.failure.status
    throw err
  }
  if (finishReason?.kind === 'aborted') {
    throw new FlashRewriteError('xqcify/cancelled', finishReason.failure.message)
  }

  const rawText = streamedDeltas.length > 0 ? streamedDeltas : completedBlocks
  const cleaned = sanitizeRewrittenOutput(rawText)
  if (cleaned.length === 0) {
    throw new FlashRewriteError('xqcify/empty-output', 'DeepSeek Flash returned an empty response.')
  }
  return cleaned
}

const PREFERRED_THINKING_EFFORTS = ['medium', 'high', 'on', 'low'] as const
const MIN_THINKING_MAX_TOKENS = 4096
const MAX_THINKING_MAX_TOKENS = 8192

function selectReasoningEffort(
  modelInfo: DshLlmResolvedModelInfo,
  thinking: boolean,
): string | undefined {
  const reasoning = modelInfo.reasoning
  if (reasoning === undefined || reasoning.efforts.length === 0) return undefined

  if (!thinking) {
    return reasoning.efforts.find(effort => effort.id === 'off')?.id
  }

  if (
    reasoning.defaultEffort !== undefined &&
    reasoning.defaultEffort !== 'off' &&
    reasoning.efforts.some(effort => effort.id === reasoning.defaultEffort)
  ) {
    return reasoning.defaultEffort
  }

  for (const preferred of PREFERRED_THINKING_EFFORTS) {
    const match = reasoning.efforts.find(effort => effort.id === preferred)
    if (match !== undefined) return match.id
  }

  return reasoning.efforts.find(effort => effort.id !== 'off')?.id
}

async function invokeSingleRoute(
  llm: DshLlmRuntime,
  candidate: FlashRouteCandidate,
  system: string,
  user: string,
  config: ResolvedXqcifyHostConfig,
  thinking: boolean,
  signal: AbortSignal,
): Promise<XqcifyRewriteResponse> {
  const messages: DshLlmGenerateOptions['messages'] = [
    { role: 'user', content: [{ type: 'text', text: user }] },
  ]
  // Reasoning tokens share the output token budget; expand budget when thinking is enabled so final text isn't truncated.
  const maxTokens = thinking
    ? Math.min(MAX_THINKING_MAX_TOKENS, Math.max(config.maxOutputTokens, MIN_THINKING_MAX_TOKENS))
    : config.maxOutputTokens

  let stream: AsyncIterable<DshLlmStreamChunk>
  if (typeof llm.prepareCall === 'function') {
    const prepared = await llm.prepareCall(
      {
        provider: candidate.provider,
        model: candidate.model,
        maxTokens,
        temperature: config.temperature,
      },
      signal,
      (controls, modelInfo) => {
        const effort = selectReasoningEffort(modelInfo, thinking)
        return effort === undefined ? controls : { ...controls, reasoningEffort: effort }
      },
    )
    signal.throwIfAborted()
    stream = prepared.stream({
      ...prepared.config,
      system,
      messages,
      signal,
    })
  } else {
    stream = llm.stream({
      provider: candidate.provider,
      model: candidate.model,
      maxTokens,
      system,
      messages,
      temperature: config.temperature,
      signal,
    })
  }

  const text = await consumeTextStream(stream, signal)
  return {
    text,
    provider: candidate.provider,
    model: candidate.model,
  }
}

/**
 * Call DeepSeek Flash via DSH's `ctx.llm` service to generate an xQc-style rewritten prompt.
 * Never persists anything into Session history and respects caller cancellation + timeout.
 */
export async function rewriteWithDeepSeekFlash(
  llm: DshLlmRuntime | undefined,
  request: XqcifyRewriteRequest,
  config: ResolvedXqcifyHostConfig,
  callerSignal?: AbortSignal,
): Promise<XqcifyRewriteResponse> {
  const checked = validatePlainPrompt(request.prompt)
  if (!checked.ok) {
    throw new FlashRewriteError(
      checked.reason === 'empty' ? 'xqcify/empty' : 'xqcify/plain-text-only',
      checked.reason === 'empty'
        ? 'Prompt must not be empty.'
        : 'Only plain text up to 6000 characters without code fences is supported.',
    )
  }

  if (llm === undefined) {
    throw new FlashRewriteError(
      'xqcify/llm-unavailable',
      'DeepSeek Harness LLM service is unavailable.',
    )
  }

  if (callerSignal?.aborted) {
    throw new FlashRewriteError('xqcify/cancelled', 'Rewrite request was cancelled.')
  }

  const candidates = await resolveFlashCandidates(llm, config)
  if (candidates.length === 0) {
    throw new FlashRewriteError(
      'xqcify/no-flash-provider',
      'No DeepSeek Flash provider is configured in DeepSeek Harness. Sign in to DeepSeek or configure a DeepSeek API key in Settings.',
    )
  }

  const thinking = request.thinking ?? config.thinking
  const prompt = buildXqcFlashPrompt({
    prompt: checked.body,
    previous: request.previous,
    attempt: request.attempt,
    noMixedLanguage: request.noMixedLanguage ?? config.noMixedLanguage,
  })

  const timeoutController = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    timeoutController.abort(new FlashRewriteError('xqcify/timeout', `DeepSeek Flash request timed out after ${config.timeoutMs}ms.`))
  }, config.timeoutMs)

  const combinedSignal =
    callerSignal === undefined
      ? timeoutController.signal
      : AbortSignal.any([callerSignal, timeoutController.signal])

  let lastError: unknown
  try {
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i]!
      const hasNext = i + 1 < candidates.length
      try {
        return await invokeSingleRoute(
          llm,
          candidate,
          prompt.system,
          prompt.user,
          config,
          thinking,
          combinedSignal,
        )
      } catch (error) {
        if (callerSignal?.aborted) {
          throw new FlashRewriteError('xqcify/cancelled', 'Rewrite request was cancelled.', { cause: error })
        }
        if (timedOut) {
          throw new FlashRewriteError(
            'xqcify/timeout',
            `DeepSeek Flash request timed out after ${config.timeoutMs}ms.`,
            { cause: error },
          )
        }
        lastError = error
        if (hasNext && isFailoverCandidateError(error)) {
          continue
        }
        break
      }
    }
  } finally {
    clearTimeout(timer)
  }

  if (lastError instanceof FlashRewriteError) throw lastError
  const message = lastError instanceof Error ? lastError.message : String(lastError)
  if (errorCodeOf(lastError)?.toUpperCase() === 'TIMEOUT') {
    throw new FlashRewriteError(
      'xqcify/timeout',
      `DeepSeek Flash request timed out: ${message}`,
      { cause: lastError },
    )
  }
  if (isAuthLikeFailure(lastError)) {
    throw new FlashRewriteError(
      'xqcify/auth',
      `DeepSeek Flash authentication failed: ${message}`,
      { cause: lastError },
    )
  }
  throw new FlashRewriteError(
    'xqcify/failed',
    `DeepSeek Flash rewrite failed: ${message}`,
    { cause: lastError },
  )
}
