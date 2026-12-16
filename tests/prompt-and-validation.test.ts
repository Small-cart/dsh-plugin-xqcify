import { describe, expect, it } from 'vitest'
import { resolveHostConfig } from '../src/host/config.ts'
import { buildXqcFlashPrompt, isChinesePrompt } from '../src/shared/prompt.ts'
import {
  MAX_XQCIFY_LENGTH,
  sanitizeRewrittenOutput,
  validatePlainPrompt,
} from '../src/shared/validation.ts'

describe('validatePlainPrompt', () => {
  it('rejects empty and whitespace-only inputs', () => {
    expect(validatePlainPrompt('')).toEqual({ ok: false, reason: 'empty' })
    expect(validatePlainPrompt('   \r\n\t  ')).toEqual({ ok: false, reason: 'empty' })
  })

  it('trims surrounding whitespace while preserving body content', () => {
    expect(validatePlainPrompt('  帮我修一下\n登录页报错  ')).toEqual({
      ok: true,
      body: '帮我修一下\n登录页报错',
    })
  })

  it('enforces the 6000-character ceiling', () => {
    const atLimit = 'a'.repeat(MAX_XQCIFY_LENGTH)
    expect(validatePlainPrompt(atLimit)).toEqual({ ok: true, body: atLimit })
    expect(validatePlainPrompt('a'.repeat(MAX_XQCIFY_LENGTH + 1))).toEqual({
      ok: false,
      reason: 'plain-text-only',
    })
  })

  it('rejects fenced code blocks and embedded object replacement characters', () => {
    expect(validatePlainPrompt('check this:\n```ts\nconst x = 1\n```')).toEqual({
      ok: false,
      reason: 'plain-text-only',
    })
    expect(validatePlainPrompt('hello \uFFFC world')).toEqual({
      ok: false,
      reason: 'plain-text-only',
    })
  })
})

describe('sanitizeRewrittenOutput', () => {
  it('strips wrapping markdown code fences and outer quotes', () => {
    expect(sanitizeRewrittenOutput('```text\n"Bro fix src/auth.ts right now"\n```')).toBe(
      'Bro fix src/auth.ts right now',
    )
    expect(sanitizeRewrittenOutput('「兄弟们快把登录页修一下」')).toBe('兄弟们快把登录页修一下')
    expect(sanitizeRewrittenOutput('“哥们把测试跑通”')).toBe('哥们把测试跑通')
  })

  it('preserves interior quotes and collapses control chars and newlines to single spaces', () => {
    expect(sanitizeRewrittenOutput('先修 "auth.ts"\u0007\n\n\n\n再跑 `pnpm test`')).toBe(
      '先修 "auth.ts" 再跑 `pnpm test`',
    )
  })
})

describe('isChinesePrompt', () => {
  it('detects Chinese prompts even alongside long URLs, paths, and identifiers', () => {
    expect(
      isChinesePrompt(
        '帮我排查 https://example.com/api/v1/sessions/12345 和 `src/client/controller.ts` 的超时问题',
      ),
    ).toBe(true)
  })

  it('detects English prompts with technical terms and file paths', () => {
    expect(
      isChinesePrompt('Fix the race condition in src/auth/refresh.ts and run `pnpm test`'),
    ).toBe(false)
  })

  it('treats mixed prompts containing CJK text outside masked spans as Chinese', () => {
    expect(isChinesePrompt('fix login timeout 问题 in auth.ts')).toBe(true)
  })
})

describe('buildXqcFlashPrompt', () => {
  it('builds Chinese initial, no-mixed-language, and reroll prompts', () => {
    const first = buildXqcFlashPrompt({ prompt: '帮我重构登录表单校验逻辑' })
    expect(first.chinese).toBe(true)
    expect(first.noMixedLanguage).toBe(false)
    expect(first.system).toContain('xQc')
    expect(first.system).toContain('口头禅')
    expect(first.system).toContain('胡言乱语')
    expect(first.system).toContain('MEGA COOK')
    expect(first.user).toContain('帮我重构登录表单校验逻辑')
    expect(first.user).not.toContain('<previous_take>')

    const pureZh = buildXqcFlashPrompt({
      prompt: '帮我重构登录表单校验逻辑',
      noMixedLanguage: true,
    })
    expect(pureZh.chinese).toBe(true)
    expect(pureZh.noMixedLanguage).toBe(true)
    expect(pureZh.system).toContain('绝对不要中英混搭')
    expect(pureZh.system).toContain('纯中文')
    expect(pureZh.user).toContain('不要中英混搭')

    const second = buildXqcFlashPrompt({
      prompt: '帮我重构登录表单校验逻辑',
      previous: '兄弟们，这登录表单校验写得也太离谱了吧，赶紧重构一下。',
      attempt: 2,
      noMixedLanguage: true,
    })
    expect(second.chinese).toBe(true)
    expect(second.noMixedLanguage).toBe(true)
    expect(second.user).toContain('第 2 版')
    expect(second.user).toContain('绝不中英混搭')
    expect(second.user).toContain('<previous_take>')
    expect(second.user).toContain('帮我重构登录表单校验逻辑')
  })

  it('builds English initial, no-mixed-language, and reroll prompts', () => {
    const first = buildXqcFlashPrompt({
      prompt: 'Optimize the sidebar rendering performance',
      previous: '   ',
      attempt: 1,
    })
    expect(first.chinese).toBe(false)
    expect(first.noMixedLanguage).toBe(false)
    expect(first.system).toContain('xQc')
    expect(first.system).toContain('catchphrases')
    expect(first.system).toContain('rambling')
    expect(first.system).toContain('MEGA COOK')
    expect(first.user).toContain('Optimize the sidebar rendering performance')
    expect(first.user).not.toContain('<previous_take>')

    const pureEn = buildXqcFlashPrompt({
      prompt: 'Optimize the sidebar rendering performance',
      noMixedLanguage: true,
    })
    expect(pureEn.chinese).toBe(false)
    expect(pureEn.noMixedLanguage).toBe(true)
    expect(pureEn.system).toContain('STRICT MONOLINGUAL RULE')
    expect(pureEn.user).toContain('no-mixed-language mode is ON')

    const reroll = buildXqcFlashPrompt({
      prompt: 'Optimize the sidebar rendering performance',
      previous: 'Chat, this sidebar is lagging like crazy, optimize the rendering.',
      attempt: 3,
    })
    expect(reroll.user).toContain('take #3')
    expect(reroll.user).toContain('<previous_take>')
  })
})

describe('resolveHostConfig', () => {
  it('applies defaults, trims explicit provider/model, and rejects invalid overrides', () => {
    expect(resolveHostConfig(undefined)).toEqual({
      provider: undefined,
      model: undefined,
      temperature: 0.9,
      maxOutputTokens: 1024,
      timeoutMs: 30_000,
      noMixedLanguage: false,
      thinking: false,
    })

    expect(
      resolveHostConfig({
        provider: '  deepseek-official  ',
        model: '  deepseek-flash ',
        temperature: 1.1,
        maxOutputTokens: 512,
        timeoutMs: 15_000,
        noMixedLanguage: true,
        thinking: true,
      }),
    ).toEqual({
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      temperature: 1.1,
      maxOutputTokens: 512,
      timeoutMs: 15_000,
      noMixedLanguage: true,
      thinking: true,
    })

    expect(() => resolveHostConfig({ temperature: 9 })).toThrow(/temperature/)
    expect(() => resolveHostConfig({ maxOutputTokens: 10 })).toThrow(/maxOutputTokens/)
    expect(() => resolveHostConfig({ timeoutMs: 100 })).toThrow(/timeoutMs/)
    expect(() => resolveHostConfig({ provider: '   ' })).toThrow(/provider/)
  })
})
