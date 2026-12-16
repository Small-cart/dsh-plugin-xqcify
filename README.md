# dsh-plugin-xqcify

> 在 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 中，将输入框里的普通需求通过 **DeepSeek Flash** 实时扩写成 Twitch 主播 **xQc** 直播间口述风格的提示词——**不改写 DSH 本体，只作为独立插件安装使用**。

灵感与交互设计来自 [wishlessable/xQcify-for-Codex](https://github.com/wishlessable/xQcify-for-Codex)，但将原版的本地模板改写升级为**每次均调用 DeepSeek Flash（经由 DSH 内置 `ctx.llm` 运行时）实时生成**，同时完整适配 DeepSeek Harness 的 Web UI 与桌面客户端（Desktop App）。

## 功能特点

- **每次实时调用 DeepSeek Flash**：直接复用你在 DeepSeek Harness 中已登录的 DeepSeek 账号（`deepseek-account`）或配置的官方 API Key（`deepseek-official`），自动按优先级查找并故障切换至 `deepseek-flash`（DeepSeek-V4.1-Flash），默认关闭思考（`reasoningEffort: 'off'`）保持极速，也可一键开启思考模式获得更贴题的改写。
- **输入框按钮 + 快捷键 + 「不要中英混搭」/「思考模式」即时开关**：
  - 在对话输入框工具栏右侧（`conversation.input.right`）挂载 **`⚡ xQcify`**、**`中英` / `不混搭`** 与 **`思考`** 组合按钮（开关偏好自动记忆）：
    - **中英（默认） / 不混搭**：切换是否允许中英混搭；开启「不混搭」后把 xQc 的口头禅、胡言乱语与嘴瓢全部汉化为纯中文（英文输入则保持纯英文），仅原样保留原句自带的代码、路径、URL 与标识符。
    - **思考（默认关）**：关闭时极速直出（`reasoningEffort: 'off'`）；点亮后开启 DeepSeek Flash 思考模式并自动扩展输出预算（过滤思考过程，仅把最终改写正文填回输入框）。
  - 默认快捷键：`Ctrl+Shift+X`（Windows / Web）、`⌘⇧X`（macOS）、`Ctrl+Shift+F9`（Desktop Linux）；如与其他快捷键冲突自动回退至 `Ctrl+Shift+F9` / `⌘⇧F9`，且可在 DSH 快捷键设置中自定义。
- **只改写不自动发送**：生成完成后把草稿替换回输入框并持久化草稿，方便你先审阅或继续补充再按回车发送。
- **支持一键撤销（`Ctrl+Z` / `⌘Z`）与防覆盖保护**：通过 DSH 编辑器 `insertText` 的版本检查（CAS）原子写入；如果你在 Flash 生成期间修改了草稿，插件会提示「草稿已变动」而不会覆盖你的新内容。
- **再点换一版（Reroll）**：对已经改写过且未手动编辑的草稿再次点击 `⚡ xQcify`，会把原始需求与上一版内容一同发给 DeepSeek Flash，生成全新开场与比喻角度的新版本；手动修改草稿后会自动重置为新的原始需求。
- **中英文自适应 + 技术字面量保护**：自动区分中文 / 英文提示词，严格保留行内反引号代码、文件路径、URL、标识符、引号字面量、具体数字与限制条件；自动拦截空输入、超 6000 字文本、`@` 引用芯片与三反引号代码块。
- **附带 `/xqcify` 斜杠命令**：可在对话框中执行 `/xqcify <你的需求>` 直接预览一段 DeepSeek Flash 改写结果（不会发给 Agent）；支持组合参数 `--pure` / `--no-mix`（禁止中英混搭）、`--mix`（允许混搭）、`--think`（开启思考模式）、`--no-think`（关闭思考模式），例如 `/xqcify --pure --think 帮我优化首页`。
- **零运行时依赖 & 零本体侵入**：`dependencies` 为空，无需修改任何 DeepSeek Harness 源码，同时兼容 Web UI（HTTP）与 Electron Desktop（IPC）。

## 安装方法

> 前提：本机已安装 Node.js ≥ 20、`pnpm` 和 DeepSeek Harness（`dsh` 或 `npx @deepseek-ai/dsh`），并在 DSH 中登录了 DeepSeek 账号或配置了 DeepSeek API Key。

### 方式一：命令行直接从 npm 安装（推荐）

直接安装到你的 `web` Profile（无需改动 DSH 本体）：

```bash
# 全局安装了 dsh 时：
dsh plugin --profile web add dsh-plugin-xqcify

# 或者通过 npx 运行时：
npx @deepseek-ai/dsh plugin --profile web add dsh-plugin-xqcify
```

如果你是从源码本地修改后安装（先执行 `pnpm install && pnpm run build`），也可以直接指向本地目录：

```bash
dsh plugin --profile web add ./path/to/dsh-plugin-xqcify
```

重启 `dsh web`（或桌面端对应 Profile）即可在输入框工具栏看到 **`⚡ xQcify`** 按钮。

如需卸载：

```bash
dsh plugin --profile web remove dsh-plugin-xqcify
```

### 方式二：在 DeepSeek Harness 插件面板安装

打开 DeepSeek Harness 的 **Plugins / 插件管理** 面板，输入包名 `dsh-plugin-xqcify`（或本地目录路径）安装并重启即可生效。

### 验证配置层（可选）

```bash
dsh web --dump-config
```

输出中出现 `# == dsh-plugin-xqcify` 与 `id: xqcify` 即表示插件已成功注入。

## 可选配置

默认无需任何配置，插件会自动查找 DeepSeek Flash（优先级：`deepseek-account` → `deepseek-official` → 其余声明了 DeepSeek Flash 模型的自定义 Provider）。

如需固定 Provider / Model 或调整生成参数，可在你的 Profile 目录下的 `cordis.patch.yml`（或 `$DSH_HOME/cordis.patch.yml`）中覆盖 `id: xqcify` 这一行：

```yaml
- id: xqcify
  config:
    provider: deepseek-official   # 可选：指定 provider id（如 deepseek-account / deepseek-official）
    model: deepseek-flash         # 可选：指定 model id，默认自动匹配 deepseek-flash
    temperature: 0.9              # 可选：采样温度，范围 0 ~ 2，默认 0.9
    maxOutputTokens: 1024         # 可选：单次最大输出 token，范围 64 ~ 8192，默认 1024
    timeoutMs: 30000              # 可选：单次请求超时毫秒数，范围 1000 ~ 180000，默认 30000
    noMixedLanguage: false        # 可选：默认是否禁止中英混搭（供 /xqcify 命令或未传开关的调用方使用），默认 false
    thinking: false               # 可选：默认是否开启 DeepSeek Flash 思考模式（供 /xqcify 命令或未传开关的调用方使用），默认 false
```

## 架构说明

- **Host 侧（`src/index.ts` → `lib/index.js`）**：
  - 在 `ctx.connection.fetch` 注册受鉴权保护的路由 `POST /api/xqcify/rewrite`（同时兼容 Web HTTP 与 Desktop IPC），解析 Connection RPC 请求后调用 `ctx.llm` 执行一次性非落盘的 DeepSeek Flash 流式推理，并返回清理后的改写文本。
  - 在 `ctx.commands` 可选注册 `/xqcify` 命令。
- **Client 侧（`src/client/index.ts` → `lib/client.js`）**：
  - 按 DSH `window.__ModuleLoader__.load(...)` 闭包格式打包，样式内联到 `meta().stylesheets`，仅外部引用 DSH 平台模块 `react` 与 `@deepseek-ai/dsh-client-ui-primitives`。
  - 通过 `ctx.connection.rpc.call('/api', 'xqcify/rewrite', ...)` 请求 Host 调用 DeepSeek Flash，在 `conversation.input.right` 插槽渲染按钮并绑定快捷键与状态提示。

## 本地开发与测试

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm run test
```

## 致谢与许可

- 原项目与 xQc 口述风格交互灵感来自 [wishlessable/xQcify-for-Codex](https://github.com/wishlessable/xQcify-for-Codex)（MIT License）。
- 本插件基于 [MIT License](./LICENSE) 发布。
