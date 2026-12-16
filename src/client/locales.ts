export const LOCALE_NAMESPACE = 'xqcify'

export type XqcifyLocaleKey =
  | 'button.label'
  | 'button.loading'
  | 'button.aria'
  | 'tooltip.rewrite'
  | 'tooltip.reroll'
  | 'tooltip.loading'
  | 'tooltip.loadingThinking'
  | 'toggle.mixed'
  | 'toggle.noMix'
  | 'toggle.aria'
  | 'toggle.tooltip.mixed'
  | 'toggle.tooltip.noMix'
  | 'thinking.label'
  | 'thinking.aria'
  | 'thinking.tooltip.off'
  | 'thinking.tooltip.on'
  | 'flash.empty'
  | 'flash.plainText'
  | 'flash.stale'
  | 'flash.noFlash'
  | 'flash.auth'
  | 'flash.timeout'
  | 'flash.failed'
  | 'shortcut.label'

export const zh: Record<XqcifyLocaleKey, string> = {
  'button.label': 'xQcify',
  'button.loading': '改写中…',
  'button.aria': '用 DeepSeek Flash 扩写输入框需求',
  'tooltip.rewrite': '调用 DeepSeek Flash 改写，再点换一版',
  'tooltip.reroll': '再点调用 DeepSeek Flash 换一版 · Ctrl+Z 可撤销',
  'tooltip.loading': '正在调用 DeepSeek Flash 生成…',
  'tooltip.loadingThinking': '正在调用 DeepSeek Flash 思考并生成…',
  'toggle.mixed': '中英',
  'toggle.noMix': '不混搭',
  'toggle.aria': '切换是否禁止中英混搭',
  'toggle.tooltip.mixed': '当前：允许中英混搭 · 点击开启「不要中英混搭」（纯中文/纯英文）',
  'toggle.tooltip.noMix': '当前：不要中英混搭（纯中文/纯英文） · 点击恢复中英混搭',
  'thinking.label': '思考',
  'thinking.aria': '切换 DeepSeek Flash 思考模式',
  'thinking.tooltip.off': '思考模式：关（极速生成） · 点击开启 DeepSeek Flash 思考模式',
  'thinking.tooltip.on': '思考模式：开（先思考再改写） · 点击关闭思考模式',
  'flash.empty': '先输入需求',
  'flash.plainText': '请用纯文本',
  'flash.stale': '草稿已变动',
  'flash.noFlash': '未配置 Flash',
  'flash.auth': 'Flash 未登录',
  'flash.timeout': '请求超时',
  'flash.failed': '改写失败',
  'shortcut.label': 'xQcify 扩写输入框需求 (DeepSeek Flash)',
}

export const en: Record<XqcifyLocaleKey, string> = {
  'button.label': 'xQcify',
  'button.loading': 'Rewriting…',
  'button.aria': 'Expand composer prompt with xQcify via DeepSeek Flash',
  'tooltip.rewrite': 'Rewrite with DeepSeek Flash, click again for another take',
  'tooltip.reroll': 'Click again for a fresh DeepSeek Flash take · Ctrl+Z to undo',
  'tooltip.loading': 'Generating with DeepSeek Flash…',
  'tooltip.loadingThinking': 'Thinking and generating with DeepSeek Flash…',
  'toggle.mixed': 'Mix',
  'toggle.noMix': 'Pure',
  'toggle.aria': 'Toggle no-mixed-language mode',
  'toggle.tooltip.mixed': 'Bilingual slang ON · Click to disable Chinese/English mixing',
  'toggle.tooltip.noMix': 'No mixed language ON · Click to allow bilingual slang',
  'thinking.label': 'Think',
  'thinking.aria': 'Toggle DeepSeek Flash thinking mode',
  'thinking.tooltip.off': 'Thinking OFF (fast) · Click to enable DeepSeek Flash thinking mode',
  'thinking.tooltip.on': 'Thinking ON (deeper, slower) · Click to disable thinking mode',
  'flash.empty': 'Type a prompt first',
  'flash.plainText': 'Plain text only',
  'flash.stale': 'Draft changed',
  'flash.noFlash': 'Flash unavailable',
  'flash.auth': 'Flash auth required',
  'flash.timeout': 'Flash timed out',
  'flash.failed': 'Rewrite failed',
  'shortcut.label': 'xQcify composer prompt (DeepSeek Flash)',
}
