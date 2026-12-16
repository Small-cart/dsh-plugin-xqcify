/** Optional Host configuration for dsh-plugin-xqcify (editable via cordis.patch.yml). */

export interface XqcifyHostConfig {
  /** Explicit LLM provider id override (e.g. 'deepseek-account' or 'deepseek-official'). Omit for automatic DeepSeek Flash discovery. */
  readonly provider?: string
  /** Explicit model id override (defaults to 'deepseek-flash' / auto-discovered Flash model). */
  readonly model?: string
  /** Sampling temperature for varied livestream takes. @default 0.9 */
  readonly temperature?: number
  /** Maximum output tokens for one rewrite call. @default 1024 */
  readonly maxOutputTokens?: number
  /** Timeout per Flash request in milliseconds. @default 30000 */
  readonly timeoutMs?: number
  /** Default setting for disabling Chinese/English mixing when a caller omits the flag. @default false */
  readonly noMixedLanguage?: boolean
  /** Default setting for enabling DeepSeek Flash thinking/reasoning mode when a caller omits the flag. @default false */
  readonly thinking?: boolean
}

export interface ResolvedXqcifyHostConfig {
  readonly provider: string | undefined
  readonly model: string | undefined
  readonly temperature: number
  readonly maxOutputTokens: number
  readonly timeoutMs: number
  readonly noMixedLanguage: boolean
  readonly thinking: boolean
}

export const DEFAULT_TEMPERATURE = 0.9
export const DEFAULT_MAX_OUTPUT_TOKENS = 1024
export const DEFAULT_TIMEOUT_MS = 30_000
export const DEFAULT_NO_MIXED_LANGUAGE = false
export const DEFAULT_THINKING = false

/**
 * Validate and resolve optional plugin configuration passed from Cordis.
 * Invalid values fail loud during plugin activation instead of silently falling back.
 */
export function resolveHostConfig(raw?: XqcifyHostConfig): ResolvedXqcifyHostConfig {
  if (raw === undefined) {
    return {
      provider: undefined,
      model: undefined,
      temperature: DEFAULT_TEMPERATURE,
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      noMixedLanguage: DEFAULT_NO_MIXED_LANGUAGE,
      thinking: DEFAULT_THINKING,
    }
  }

  const provider = raw.provider?.trim()
  if (raw.provider !== undefined && (!provider || provider.length === 0)) {
    throw new Error('dsh-plugin-xqcify: config.provider must be a non-empty string when set')
  }

  const model = raw.model?.trim()
  if (raw.model !== undefined && (!model || model.length === 0)) {
    throw new Error('dsh-plugin-xqcify: config.model must be a non-empty string when set')
  }

  const temperature = raw.temperature ?? DEFAULT_TEMPERATURE
  if (typeof temperature !== 'number' || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error('dsh-plugin-xqcify: config.temperature must be a finite number between 0 and 2')
  }

  const maxOutputTokens = raw.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 64 || maxOutputTokens > 8192) {
    throw new Error('dsh-plugin-xqcify: config.maxOutputTokens must be an integer between 64 and 8192')
  }

  const timeoutMs = raw.timeoutMs ?? DEFAULT_TIMEOUT_MS
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 180_000) {
    throw new Error('dsh-plugin-xqcify: config.timeoutMs must be an integer between 1000 and 180000')
  }

  const noMixedLanguage = raw.noMixedLanguage ?? DEFAULT_NO_MIXED_LANGUAGE
  if (typeof noMixedLanguage !== 'boolean') {
    throw new Error('dsh-plugin-xqcify: config.noMixedLanguage must be a boolean when set')
  }

  const thinking = raw.thinking ?? DEFAULT_THINKING
  if (typeof thinking !== 'boolean') {
    throw new Error('dsh-plugin-xqcify: config.thinking must be a boolean when set')
  }

  return {
    provider,
    model,
    temperature,
    maxOutputTokens,
    timeoutMs,
    noMixedLanguage,
    thinking,
  }
}
