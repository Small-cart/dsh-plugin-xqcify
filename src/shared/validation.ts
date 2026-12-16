/** Shared validation, RPC path constants, and output cleanup used by Host and Client. */

/** Exact authenticated Fetch route registered on DSH's shared /api channel. */
export const XQCIFY_RPC_CHANNEL = '/api'
export const XQCIFY_RPC_ENDPOINT = 'xqcify/rewrite'
export const XQCIFY_FETCH_PATH = `${XQCIFY_RPC_CHANNEL}/${XQCIFY_RPC_ENDPOINT}`

/** Maximum supported prompt length in UTF-16 code units, matching upstream xQcify. */
export const MAX_XQCIFY_LENGTH = 6000

/** Request payload sent from the Client composer to the Host plugin over ctx.connection. */
export interface XqcifyRewriteRequest {
  readonly prompt: string
  readonly previous?: string
  readonly attempt?: number
  /** When true, forbid mixing Chinese and English slang in the rewritten output (preserving verbatim literals). */
  readonly noMixedLanguage?: boolean
  /** When true, enable DeepSeek Flash thinking/reasoning mode before producing the rewritten prompt. */
  readonly thinking?: boolean
}

/** Successful rewrite payload returned from the Host plugin. */
export interface XqcifyRewriteResponse {
  readonly text: string
  readonly provider: string
  readonly model: string
}

/** Validation outcome for a plain-text prompt candidate. */
export type PromptValidationResult =
  | { readonly ok: true; readonly body: string }
  | { readonly ok: false; readonly reason: 'empty' | 'plain-text-only' }

/**
 * Validate whether raw composer or command input is eligible for xQcify rewriting.
 * @param raw - Untrimmed prompt text.
 * @returns Normalized body or rejection reason.
 */
export function validatePlainPrompt(raw: string): PromptValidationResult {
  const body = raw.trim()
  if (body.length === 0) return { ok: false, reason: 'empty' }
  if (body.length > MAX_XQCIFY_LENGTH || raw.includes('```') || raw.includes('\uFFFC')) {
    return { ok: false, reason: 'plain-text-only' }
  }
  return { ok: true, body }
}

/**
 * Normalize model output into clean plain text ready for direct composer insertion.
 * Strips accidental outer code fences or wrapping quotes and removes control characters.
 * @param raw - Raw text returned by DeepSeek Flash.
 * @returns Cleaned prompt text.
 */
export function sanitizeRewrittenOutput(raw: string): string {
  let text = raw.trim()

  // Strip a single accidental surrounding markdown fence if the model added one.
  const fenced = /^```(?:[a-zA-Z0-9_-]+)?\s*\r?\n([\s\S]*?)\r?\n```$/u.exec(text)
  if (fenced?.[1] !== undefined) {
    text = fenced[1].trim()
  }

  // Strip matching outer quotation marks if the entire output was wrapped as one quote.
  const pairs: readonly (readonly [string, string])[] = [
    ['"', '"'],
    ['“', '”'],
    ['「', '」'],
  ]
  for (const [open, close] of pairs) {
    if (
      text.length >= 2 &&
      text.startsWith(open) &&
      text.endsWith(close) &&
      !text.slice(1, -1).includes(open) &&
      !text.slice(1, -1).includes(close)
    ) {
      text = text.slice(1, -1).trim()
      break
    }
  }

  // Collapse control characters and line breaks to clean single spaces, matching xQcify single-paragraph output.
  return text
    .replace(/[\uE100-\uE11D\uFFFC]/gu, '')
    .replace(/[\x00-\x1f]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
