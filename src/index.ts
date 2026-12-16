import {
  resolveHostConfig,
  type ResolvedXqcifyHostConfig,
  type XqcifyHostConfig,
} from './host/config.ts'
import {
  DEFAULT_FLASH_MODEL_ID,
  FlashRewriteError,
  resolveFlashCandidates,
  rewriteWithDeepSeekFlash,
  type FlashRewriteErrorCode,
  type FlashRouteCandidate,
} from './host/flash-rewriter.ts'
import { buildXqcFlashPrompt, isChinesePrompt, type BuiltXqcPrompt } from './shared/prompt.ts'
import {
  MAX_XQCIFY_LENGTH,
  sanitizeRewrittenOutput,
  validatePlainPrompt,
  XQCIFY_FETCH_PATH,
  XQCIFY_RPC_CHANNEL,
  XQCIFY_RPC_ENDPOINT,
  type PromptValidationResult,
  type XqcifyRewriteRequest,
  type XqcifyRewriteResponse,
} from './shared/validation.ts'
import type {
  ConnectionRpcResult,
  DshContext,
  DshHostConnectionService,
  DshLlmRuntime,
} from './types/dsh-ambient.d.ts'

export {
  buildXqcFlashPrompt,
  DEFAULT_FLASH_MODEL_ID,
  FlashRewriteError,
  isChinesePrompt,
  MAX_XQCIFY_LENGTH,
  resolveFlashCandidates,
  resolveHostConfig,
  rewriteWithDeepSeekFlash,
  sanitizeRewrittenOutput,
  validatePlainPrompt,
  XQCIFY_FETCH_PATH,
  XQCIFY_RPC_CHANNEL,
  XQCIFY_RPC_ENDPOINT,
  type BuiltXqcPrompt,
  type FlashRewriteErrorCode,
  type FlashRouteCandidate,
  type PromptValidationResult,
  type ResolvedXqcifyHostConfig,
  type XqcifyHostConfig,
  type XqcifyRewriteRequest,
  type XqcifyRewriteResponse,
}

/** Cordis plugin name for the DeepSeek Harness xQcify bundle. */
export const name = 'xqcify'

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseRpcEnvelope(
  body: unknown,
):
  | { readonly ok: true; readonly rpcId: string; readonly payload: XqcifyRewriteRequest }
  | { readonly ok: false; readonly rpcId: string; readonly message: string } {
  const rawId = isPlainRecord(body) && typeof body.rpcId === 'string' ? body.rpcId : 'invalid-request'
  if (
    !isPlainRecord(body) ||
    body.type !== 'client-request' ||
    typeof body.rpcId !== 'string' ||
    body.rpcId.length === 0
  ) {
    return { ok: false, rpcId: rawId, message: 'Invalid Connection RPC client-request envelope.' }
  }
  if (body.method !== XQCIFY_RPC_ENDPOINT) {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: `Unexpected method ${JSON.stringify(body.method)} for ${XQCIFY_RPC_ENDPOINT}.`,
    }
  }
  if (!isPlainRecord(body.payload) || typeof body.payload.prompt !== 'string') {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: 'Payload must be an object with a string prompt.',
    }
  }
  const previous = body.payload.previous
  if (previous !== undefined && typeof previous !== 'string') {
    return { ok: false, rpcId: body.rpcId, message: 'Payload previous must be a string when supplied.' }
  }
  const attempt = body.payload.attempt
  if (attempt !== undefined && (typeof attempt !== 'number' || !Number.isSafeInteger(attempt) || attempt < 1)) {
    return { ok: false, rpcId: body.rpcId, message: 'Payload attempt must be a positive integer when supplied.' }
  }
  const noMixedLanguage = body.payload.noMixedLanguage
  if (noMixedLanguage !== undefined && typeof noMixedLanguage !== 'boolean') {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: 'Payload noMixedLanguage must be a boolean when supplied.',
    }
  }
  const thinking = body.payload.thinking
  if (thinking !== undefined && typeof thinking !== 'boolean') {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: 'Payload thinking must be a boolean when supplied.',
    }
  }
  return {
    ok: true,
    rpcId: body.rpcId,
    payload: {
      prompt: body.payload.prompt,
      ...(previous === undefined ? {} : { previous }),
      ...(attempt === undefined ? {} : { attempt }),
      ...(noMixedLanguage === undefined ? {} : { noMixedLanguage }),
      ...(thinking === undefined ? {} : { thinking }),
    },
  }
}

function rpcJsonResponse(rpcId: string, result: ConnectionRpcResult<XqcifyRewriteResponse>): Response {
  return Response.json({
    type: 'server-response',
    rpcId,
    result,
  })
}

function resolveLlm(ctx: DshContext): DshLlmRuntime | undefined {
  return typeof ctx.get === 'function' ? ctx.get('llm') : ctx.llm
}

function toRpcFailure(error: unknown): Extract<ConnectionRpcResult<never>, { ok: false }> {
  if (error instanceof FlashRewriteError) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        details: {},
      },
    }
  }
  return {
    ok: false,
    error: {
      code: 'xqcify/failed',
      message: error instanceof Error ? error.message : String(error),
      details: {},
    },
  }
}

/**
 * Host-side DeepSeek Harness plugin entry.
 * 1. Registers an authenticated owner-only `/api/xqcify/rewrite` route on `ctx.connection.fetch`
 *    (works in both Web UI HTTP and Electron Desktop IPC without modifying DSH itself).
 * 2. Registers `/xqcify <prompt>` when `ctx.commands` is active so users can also preview Flash rewrites via slash command.
 * Every invocation calls DeepSeek Flash through DSH's `ctx.llm` runtime.
 */
export function apply(ctx: DshContext, rawConfig?: XqcifyHostConfig): void {
  const config = resolveHostConfig(rawConfig)

  ctx.inject(['connection'], (scope) => {
    const connection = scope.connection as DshHostConnectionService | undefined
    if (connection?.fetch === undefined) return
    const dispose = connection.fetch.register({
      path: XQCIFY_FETCH_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request: Request): Promise<Response> => {
        if (request.method !== 'POST') {
          return new Response('method not allowed', { status: 405, headers: { allow: 'POST' } })
        }
        const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
        if (mediaType !== 'application/json') {
          return new Response('content type must be application/json', { status: 415 })
        }
        let body: unknown
        try {
          body = await request.json()
        } catch (_parseError) {
          return new Response('body is not JSON', { status: 400 })
        }
        const parsed = parseRpcEnvelope(body)
        if (!parsed.ok) {
          return rpcJsonResponse(parsed.rpcId, {
            ok: false,
            error: {
              code: 'gateway/bad-request',
              message: parsed.message,
              details: {},
            },
          })
        }
        try {
          const response = await rewriteWithDeepSeekFlash(
            resolveLlm(ctx),
            parsed.payload,
            config,
            request.signal,
          )
          return rpcJsonResponse(parsed.rpcId, { ok: true, value: response })
        } catch (error) {
          return rpcJsonResponse(parsed.rpcId, toRpcFailure(error))
        }
      },
    })
    scope.effect(() => () => {
      void dispose()
    }, 'xqcify: host fetch route')
  })

  ctx.inject(['commands'], (scope) => {
    const commands = scope.commands
    if (commands === undefined) return
    scope.effect(() => {
      try {
        return commands.register({
          name: 'xqcify',
          description: 'Use DeepSeek Flash to rewrite a prompt into xQc-style livestream commentary without sending it to the agent.',
          input: { hint: '[--pure|--mix] [--think|--no-think] <prompt>' },
          handler: async ({ rawInput, signal }) => {
            let promptText = rawInput.trim()
            let noMixedLanguage: boolean | undefined
            let thinking: boolean | undefined
            while (promptText.length > 0) {
              if (/^--(?:pure|no-mix)(?:\s+|$)/i.test(promptText)) {
                noMixedLanguage = true
                promptText = promptText.replace(/^--(?:pure|no-mix)\s*/i, '')
              } else if (/^--mix(?:\s+|$)/i.test(promptText)) {
                noMixedLanguage = false
                promptText = promptText.replace(/^--mix\s*/i, '')
              } else if (/^--(?:think|thinking)(?:\s+|$)/i.test(promptText)) {
                thinking = true
                promptText = promptText.replace(/^--(?:think|thinking)\s*/i, '')
              } else if (/^--no-think(?:ing)?(?:\s+|$)/i.test(promptText)) {
                thinking = false
                promptText = promptText.replace(/^--no-think(?:ing)?\s*/i, '')
              } else {
                break
              }
            }
            try {
              const result = await rewriteWithDeepSeekFlash(
                resolveLlm(ctx),
                {
                  prompt: promptText,
                  ...(noMixedLanguage === undefined ? {} : { noMixedLanguage }),
                  ...(thinking === undefined ? {} : { thinking }),
                },
                config,
                signal,
              )
              return { kind: 'success', text: result.text }
            } catch (error) {
              if (error instanceof FlashRewriteError) {
                if (error.code === 'xqcify/empty') {
                  return { kind: 'error', text: '请先输入需求，例如：/xqcify 帮我优化首页加载速度' }
                }
                if (error.code === 'xqcify/plain-text-only') {
                  return { kind: 'error', text: '仅支持 6000 字以内的纯文本（不含代码块或嵌入对象）。' }
                }
                return { kind: 'error', text: error.message }
              }
              return {
                kind: 'error',
                text: error instanceof Error ? error.message : String(error),
              }
            }
          },
        })
      } catch (error) {
        console.warn('[dsh-plugin-xqcify] Skipped /xqcify host command registration:', error)
        return undefined
      }
    }, 'xqcify: host command')
  })
}
