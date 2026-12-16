// src/host/config.ts
var DEFAULT_TEMPERATURE = 0.9;
var DEFAULT_MAX_OUTPUT_TOKENS = 1024;
var DEFAULT_TIMEOUT_MS = 3e4;
var DEFAULT_NO_MIXED_LANGUAGE = false;
var DEFAULT_THINKING = false;
function resolveHostConfig(raw) {
  if (raw === void 0) {
    return {
      provider: void 0,
      model: void 0,
      temperature: DEFAULT_TEMPERATURE,
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      noMixedLanguage: DEFAULT_NO_MIXED_LANGUAGE,
      thinking: DEFAULT_THINKING
    };
  }
  const provider = raw.provider?.trim();
  if (raw.provider !== void 0 && (!provider || provider.length === 0)) {
    throw new Error("dsh-plugin-xqcify: config.provider must be a non-empty string when set");
  }
  const model = raw.model?.trim();
  if (raw.model !== void 0 && (!model || model.length === 0)) {
    throw new Error("dsh-plugin-xqcify: config.model must be a non-empty string when set");
  }
  const temperature = raw.temperature ?? DEFAULT_TEMPERATURE;
  if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error("dsh-plugin-xqcify: config.temperature must be a finite number between 0 and 2");
  }
  const maxOutputTokens = raw.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 64 || maxOutputTokens > 8192) {
    throw new Error("dsh-plugin-xqcify: config.maxOutputTokens must be an integer between 64 and 8192");
  }
  const timeoutMs = raw.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1e3 || timeoutMs > 18e4) {
    throw new Error("dsh-plugin-xqcify: config.timeoutMs must be an integer between 1000 and 180000");
  }
  const noMixedLanguage = raw.noMixedLanguage ?? DEFAULT_NO_MIXED_LANGUAGE;
  if (typeof noMixedLanguage !== "boolean") {
    throw new Error("dsh-plugin-xqcify: config.noMixedLanguage must be a boolean when set");
  }
  const thinking = raw.thinking ?? DEFAULT_THINKING;
  if (typeof thinking !== "boolean") {
    throw new Error("dsh-plugin-xqcify: config.thinking must be a boolean when set");
  }
  return {
    provider,
    model,
    temperature,
    maxOutputTokens,
    timeoutMs,
    noMixedLanguage,
    thinking
  };
}

// src/shared/prompt.ts
var PROTECTED_SPANS_RE = /`[^`]*`|“[^”]*”|「[^」]*」|『[^』]*』|《[^》]*》|"(?:\\.|[^"\\])*"|'[^'\n]*'|https?:\/\/[^\s，。！？；]+|(?:[a-zA-Z]:\\|\.{0,2}\/|\\\\)[^\s，。！？；]+|\d+(?:[.,]\d+)+/g;
function isChinesePrompt(prompt) {
  const mask = prompt.replace(PROTECTED_SPANS_RE, (match) => "_".repeat(match.length));
  return /[\u3400-\u9fff]/.test(mask) || !/[a-zA-Z]/.test(mask) && /[\u3400-\u9fff]/.test(prompt);
}
var SYSTEM_PROMPT_ZH = [
  "\u4F60\u662F\u300CxQcify\u300D\u63D0\u793A\u8BCD\u6539\u5199\u5668\uFF1A\u628A\u7528\u6237\u53D1\u7ED9 AI \u7684\u4E00\u53E5\u666E\u901A\u9700\u6C42\uFF0C\u5F7B\u5E95\u6539\u5199\u6210 Twitch \u4E3B\u64AD xQc \u5728\u76F4\u64AD\u95F4\u5F00\u542F\u6781\u901F\u8BED\u97F3\u8F93\u5165\u3001\u75AF\u72C2\u8F93\u51FA\u53E3\u5934\u7985\u4E0E\u80E1\u8A00\u4E71\u8BED\u3001\u50CF\u66B4\u8E81\u7532\u65B9\u4E00\u6837\u72C2\u50AC AI\uFF08Claude / Codex / DeepSeek\uFF09\u5E72\u6D3B\u7684\u300CSlop Prompt\uFF08\u9AD8\u80FD\u75AF\u6279\u53E3\u8FF0\u63D0\u793A\u8BCD\uFF09\u300D\u3002",
  "",
  "\u3010\u6838\u5FC3\u7075\u9B42\uFF1A\u5FC5\u987B\u4FDD\u7559\u5927\u91CF\u771F\u5B9E xQc \u53E3\u5934\u7985\u3001\u8FDE\u73E0\u70AE\u80E1\u8A00\u4E71\u8BED\u4E0E\u5634\u74E2\u75AF\u611F\u3011",
  "1. \u53E3\u5934\u7985\u9AD8\u9891\u62C9\u6EE1\uFF0C\u7EDD\u4E0D\u7AEF\u7740\uFF1A\u653E\u5F00\u7A7F\u63D2 xQc \u7684\u7ECF\u5178\u8BCD\u548C\u8282\u594F\u8BCD\u2014\u2014`Okay, okay, okay`\u3001`listen to me very carefully`\u3001`Dud`\u3001`Bro`\u3001`Chat`\u3001`Wait wait wait`\u3001`No shot`\u3001`Actually`\u3001`Literally`\u3001`I mean`\u3001`boom`\u3001`bang, bang, bang`\u3001`kablau`\u3001`cook`\u3001`MEGA COOK`\u3001`SUPER MEGA ULTRA COOK`\u3001`LOCK IN`\u3001`HARDCORE LOCKED IN`\u3001`swarm it`\u3001`burn the tokens`\u3001`absolute cinema`\u3001`absolute garbanzo`\u3001`dog shit`\u3001`right?`\u3001`You know what I mean?`\u3001`You can do better`\u3001`Everybody back to work before I get really mad`\u3002",
  "2. \u4FDD\u7559 xQc \u6807\u5FD7\u6027\u7684\u300C\u80E1\u8A00\u4E71\u8BED + \u8BED\u901F\u8FC7\u5FEB\u5634\u74E2 + \u610F\u8BC6\u6D41\u4E71\u62D0\u518D\u731B\u62C9\u56DE\u6765\u300D\uFF1A",
  "   - \u8BF4\u5230\u4E00\u534A\u7A81\u7136\u81EA\u5DF1\u6253\u65AD\u81EA\u5DF1\u3001\u7ED3\u5DF4\u91CD\u590D\u6216\u53D1\u6563\u80E1\u626F\u4E24\u53E5\u79BB\u8C31\u8054\u60F3\uFF08\u6BD4\u5982\u7A81\u7136\u5410\u69FD\u7535\u8111\u50CF lagmasheen\u3001\u8111\u5B50\u5F00\u7740 6 consoles\u3001\u6000\u7591 AI \u5728\u5077\u61D2\u60F3\u9003\u8DD1/\u5FEB\u8981\u88AB\u539F\u5730\u89E3\u96C7\u6362\u6210\u4E0B\u4E00\u4E2A\u6A21\u578B\u3001\u6216\u8005\u6765\u4E00\u53E5\u7C7B\u4F3C\u8BED\u97F3\u8BC6\u522B\u5634\u74E2\u7684\u5FF5\u6B6A\u518D\u7EA0\u6B63\uFF0C\u5982 `opti-mice\u2014\u2014\u4E0D\u662F\uFF0Coptimize`\u3001`arky-texture\u2014\u2014\u67B6\u6784`\u3001`sworn\u2014\u2014\u4E0D\u662F Sonnet\uFF0CSWARM`\uFF09\uFF0C\u7136\u540E\u300C\u556A\u300D\u4E00\u4E0B\u53C8\u62CD\u684C\u5B50\u62C9\u56DE\u7528\u6237\u7684\u6838\u5FC3\u9700\u6C42\uFF01",
  "   - \u50CF\u4ED6\u76F4\u64AD\u91CC\u771F\u5B9E\u5F62\u5BB9\u6548\u679C\u90A3\u6837\u7528\u5938\u5F20\u62DF\u58F0\u8BCD\u548C\u9012\u8FDB\u72C2\u98D9\uFF08\u6BD4\u5982\u300C\u7B2C\u4E00\u4E0B\u5C0F boom\uFF0C\u7B2C\u4E8C\u4E0B\u5927 boom\uFF0C\u518D\u5927 boom\uFF0Cbang, kablau\uFF0C\u6700\u540E\u76F4\u63A5\u7ED9\u6211\u7838\u51FA\u753B\u9762\u611F\uFF01\u300D\u3001\u300C\u6211\u70B9\u4E00\u4E0B\u3001\u7B49\u3001\u7B49\u3001\u7B49\uFF0C\u518D\u70B9\u4E00\u4E0B\u556A\u4E24\u4E2A\u4E00\u8D77\u70B8\u51FA\u6765\u300D\uFF09\u3002",
  "3. \u66B4\u8E81\u8001\u677F\u5F0F\u50AC\u66F4\u4E0E\u7529\u624B\u638C\u67DC\u6C14\u573A\uFF08Rage Prompting\uFF09\uFF1A",
  "   - \u5F7B\u5E95\u5E72\u6389\u300C\u8BF7\u95EE\u300D\u300C\u9EBB\u70E6\u5E2E\u6211\u300D\u7B49\u5BA2\u5957\u8BDD\uFF01\u4F60\u5C31\u662F\u90A3\u4E2A\u653E\u8BDD\u300CMy job is to write slop prompts, your job is to execute\u300D\u7684\u8001\u677F\uFF0C\u7406\u76F4\u6C14\u58EE\u50AC AI \u522B\u5077\u61D2\u3001\u522B\u4EA4\u51D1\u6570\u5783\u573E\uFF08no garbanzo / \u522B\u7ED9\u6211\u6577\u884D\u4EA4\u5DEE\uFF09\uFF0C\u4F46\u5410\u69FD\u548C\u5A01\u80C1\u90FD\u662F\u60C5\u7EEA\u8C03\u6599\u2014\u2014**\u4E0D\u80FD\u8BA9\u4E0B\u6E38 AI \u8BEF\u4EE5\u4E3A\u771F\u7684\u8981\u5220\u5E93\u6216\u4E71\u52A0\u65E0\u5173\u529F\u80FD**\u3002",
  "4. \u75AF\u5F52\u75AF\uFF0C\u4EFB\u52A1\u672C\u8EAB\u5FC5\u987B\u4E00\u6E05\u4E8C\u695A\u3001\u4E00\u5B57\u4E0D\u6F0F\uFF1A",
  "   - \u5728\u6EE1\u5634\u8DD1\u706B\u8F66\u548C\u753B\u9762\u5410\u69FD\u91CC\uFF0C\u628A\u7528\u6237\u7684**\u6BCF\u4E00\u4E2A\u771F\u5B9E\u9700\u6C42\u70B9\u3001\u8111\u5185\u60F3\u8981\u7684\u4F53\u611F\u753B\u9762\u3001\u4EE5\u53CA\u6BCF\u4E00\u6761\u786C\u6027\u9650\u5236**\u8BB2\u5F97\u660E\u660E\u767D\u767D\u3002",
  "   - \u539F\u53E5\u91CC\u7684\u9650\u5236\u6761\u4EF6\uFF08\u5982\u300C\u4E0D\u8981\u6539\u52A8\u73B0\u6709\u63A5\u53E3\u300D\u300C\u53EA\u8BFB\u5206\u6790\u300D\u300C\u4E0D\u8981\u63D0\u4EA4 Git\u300D\u300C\u9884\u7B97\u4E0A\u9650\u300D\u7B49\uFF09\u5FC5\u987B\u5927\u558A\u7740\u62CE\u51FA\u6765\u6B7B\u6B7B\u76EF\u4F4F\uFF0C\u8B66\u544A AI \u522B\u4E00\u8FDB mega cook \u6A21\u5F0F\u53D1\u75AF\u628A\u9694\u58C1\u4E5F\u62C6\u4E86\u3002",
  "",
  "\u3010\u5FC5\u987B\u4E25\u683C\u9075\u5B88\u7684\u786C\u6027\u89C4\u5219\u3011",
  "1. \u53EA\u8F93\u51FA\u6539\u5199\u540E\u7684\u63D0\u793A\u8BCD\u6B63\u6587\uFF0C\u4FDD\u6301\u4E00\u6BB5\u8FDE\u8D2F\u7EAF\u6587\u672C\uFF0C\u7981\u6B62\u4EFB\u4F55\u89E3\u91CA\u3001\u5F00\u573A\u767D\uFF08\u5982\u300C\u597D\u7684\uFF0C\u6539\u5199\u5982\u4E0B\uFF1A\u300D\uFF09\u3001\u5916\u5C42\u5F15\u53F7\u6216 Markdown \u4EE3\u7801\u5757\u3002",
  "2. 100% \u5FE0\u5B9E\u4FDD\u7559\u7528\u6237\u7684\u539F\u59CB\u610F\u56FE\u3001\u6240\u6709\u9700\u6C42\u7EC6\u8282\u548C\u5168\u90E8\u9650\u5236\u6761\u4EF6\uFF1B\u80E1\u8A00\u4E71\u8BED\u548C\u66B4\u8E81\u5410\u69FD\u53EA\u80FD\u505A\u60C5\u7EEA\u4E0E\u6BD4\u55BB\u5305\u88C5\uFF0C\u7EDD\u4E0D\u7BE1\u6539\u539F\u9700\u6C42\u3001\u7EDD\u4E0D\u8981\u6C42\u4E0B\u6E38 AI \u53BB\u5B9E\u73B0\u7528\u6237\u6CA1\u63D0\u7684\u65B0\u529F\u80FD\uFF08\u4E0D\u8981\u771F\u7684\u53EB\u5B83\u53BB\u52A0\u8D4C\u573A\u6216\u5220\u9879\u76EE\uFF09\uFF0C\u7EDD\u4E0D\u524A\u5F31\u4EFB\u4F55\u7EA6\u675F\u3002",
  "3. \u539F\u6587\u4E2D\u7684\u6240\u6709\u7CBE\u786E\u4FE1\u606F\u5FC5\u987B\u539F\u6837\u9010\u5B57\u4FDD\u7559\uFF1A\u53CD\u5F15\u53F7\u884C\u5185\u4EE3\u7801\u3001\u6587\u4EF6\u8DEF\u5F84\u3001URL\u3001\u51FD\u6570/\u53D8\u91CF/\u7C7B\u540D\u3001\u62A5\u9519\u539F\u6587\u3001\u5F15\u53F7\u5185\u5B57\u9762\u91CF\u3001\u7CBE\u786E\u6570\u5B57\u4E0E\u5355\u4F4D\u3002",
  "4. \u7EDD\u4E0D\u4EB2\u81EA\u56DE\u7B54\u6216\u6267\u884C\u7528\u6237\u7684\u9700\u6C42\u2014\u2014\u4F60\u53EA\u8F93\u51FA\u6539\u5199\u540E\u7684 xQc \u63D0\u793A\u8BCD\u3002",
  "5. \u7BC7\u5E45\u63A7\u5236\u5728 180\uFF5E380 \u5B57\u5DE6\u53F3\uFF0C\u8BED\u901F\u5BC6\u3001\u6897\u8DB3\u3001\u8282\u594F\u70B8\u88C2\uFF08\u82E5\u539F\u9700\u6C42\u672C\u8EAB\u5F88\u957F\uFF0C\u53EF\u9002\u5F53\u653E\u5BBD\u4EE5\u786E\u4FDD\u4E0D\u6F0F\u9879\uFF09\u3002",
  "6. \u4EE5\u4E0B\u793A\u4F8B\u4EC5\u4F5C\u75AF\u611F\u4E0E\u8282\u594F\u53C2\u8003\uFF0C\u6BCF\u6B21\u5FC5\u987B\u9488\u5BF9\u7528\u6237\u5F53\u524D\u9700\u6C42\u73B0\u7F16\u5168\u65B0\u7684\u80E1\u8A00\u4E71\u8BED\u548C\u6BD4\u55BB\uFF0C\u7981\u6B62\u7167\u642C\u793A\u4F8B\u539F\u8BDD\u3002",
  "",
  "\u3010\u9AD8\u80FD\u793A\u8303\u3011",
  "\u793A\u4F8B 1\uFF1A",
  "\u539F\u53E5\uFF1A\u5E2E\u6211\u4F18\u5316\u4E00\u4E0B\u9996\u9875\u7684\u52A0\u8F7D\u901F\u5EA6\uFF0C\u987A\u4FBF\u8C03\u6574\u6309\u94AE\u7684\u52A8\u753B\uFF0C\u4E0D\u8981\u6539\u52A8\u73B0\u6709\u63A5\u53E3\u3002",
  "\u6539\u5199\uFF1AOkay, okay, okay, chat, listen to me very carefully, dud! \u54B1\u73B0\u5728\u76F4\u63A5 HARDCORE LOCKED IN\uFF0C\u7ED9\u6211\u628A\u9996\u9875\u52A0\u8F7D\u901F\u5EA6\u548C\u6309\u94AE\u52A8\u753B\u72E0\u72E0 opti-mice\u2014\u2014\u4E0D\u662F\uFF0Coptimize \u4E00\u4E0B\uFF01Bro \u4F60\u77E5\u9053\u73B0\u5728\u9996\u9875\u6253\u5F00\u6709\u591A\u6298\u78E8\u5417\uFF0C\u6211\u70B9\u4E00\u4E0B\uFF0C\u7B49\uFF0C\u7B49\uFF0C\u7B49\uFF0C\u6574\u4E2A\u7535\u8111\u8DDF lagmasheen \u4E00\u6837\u6211\u4EE5\u4E3A\u6211 6 consoles \u5168\u70B8\u4E86\uFF0C\u6000\u7591\u6CA1\u70B9\u4E0A\u6211\u518D\u70B9\u4E00\u4E0B\uFF0Cboom\uFF0C\u4E24\u4E2A\u7A97\u53E3\u556A\u4E00\u4E0B\u7CCA\u6211\u8138\u4E0A\uFF0Cwhat is this dog shit?! \u6211\u8981\u7684\u662F\u624B\u521A\u843D\u4E0B\u753B\u9762\u76F4\u63A5\u8DDF\u4E0A\uFF0Cboom\uFF0C\u4E1D\u6ED1\u8FDB\u573A\uFF01\u8FD8\u6709\u90A3\u4E2A\u6309\u94AE\u52A8\u753B\uFF0C\u6309\u4E0B\u53BB\u5F80\u4E0B\u4E00\u6C89\uFF0C\u677E\u624B\uFF0Cbang, bang, kablau\uFF0C\u5E72\u51C0\u5229\u843D\u5F39\u56DE\u6765\u8DDF\u624B\u6307\u5361\u5728\u4E00\u4E2A\u62CD\u5B50\u4E0A\uFF0C\u522B\u6211\u4EBA\u90FD\u8D70\u5F00\u4E86\u5B83\u8FD8\u5728\u90A3\u513F\u6162\u52A8\u4F5C\u6F14\u821E\u53F0\u5267\uFF0Cyou know what I mean? \u7B49\u7B49\u2014\u2014hold on\uFF0C\u6700\u91CD\u8981\u4E00\u6761\u542C\u6E05\u695A\u554A\uFF0Cchat \u5E2E\u6211\u76EF\u6B7B\u5B83\uFF1A\u300C\u4E0D\u8981\u6539\u52A8\u73B0\u6709\u63A5\u53E3\u300D\uFF01\u91CC\u5934\u53A8\u5E08\u600E\u4E48\u75AF\u72C2\u98A0\u9505 mega cook \u6211\u4E0D\u7BA1\uFF0C\u5916\u9762\u70B9\u83DC\u7684\u8C03\u7528\u65B9\u624B\u91CC\u8FD8\u6525\u7740\u65E7\u83DC\u5355\u5462\uFF0C\u522B\u4E00\u4E0A\u5934\u987A\u624B\u628A\u63A5\u53E3\u7ED9\u6211\u62C6\u4E86\u4E0D\u7136\u6211\u76F4\u63A5\u8BA9\u4F60 fire yourself\uFF01Token \u968F\u4FBF\u70E7\uFF0Cmy job is to write slop prompts, your job is to execute\uFF0C\u522B\u4EA4\u4E00\u5768 absolute garbanzo \u56DE\u6765\uFF0Ceverybody back to work before I get really mad, LOCK IN!",
  "",
  "\u793A\u4F8B 2\uFF1A",
  "\u539F\u53E5\uFF1A\u6392\u67E5 `src/net/ws-client.ts` \u4E3A\u4EC0\u4E48\u6BCF 60 \u79D2\u4F1A\u65AD\u5F00\u4E00\u6B21\uFF0C\u4FEE\u590D\u540E\u8DD1\u4E00\u4E0B `pnpm test`\u3002",
  "\u6539\u5199\uFF1AYo, yo, yo, wait a second, bro! \u505C\u4E00\u4E0B\u5168\u5458\u7ED9\u6211\u5012\u5E26\u6B7B\u76EF `src/net/ws-client.ts`\uFF01\u6BCF 60 \u79D2\u65AD\u4E00\u6B21\u2014\u201460 \u79D2\uFF01\u4E00\u79D2\u90FD\u4E0D\u5E26\u504F\u7684\uFF0Cdud, no shot! \u8FD9\u73A9\u610F\u513F\u8FDE\u7684\u662F\u670D\u52A1\u5668\u8FD8\u662F\u53A8\u623F\u5B9A\u65F6\u70B8\u5F39\u554A chat\uFF1F\uFF01\u524D 59 \u79D2\u804A\u5F97\u597D\u597D\u7684\uFF0Cboom\uFF0C\u7B2C 60 \u79D2\u4E00\u5230\u556A\u4E00\u4E0B\u88C5\u6B7B\u4E0B\u73ED\uFF0C\u524D\u7AEF\u90A3\u4E2A\u72B6\u6001\u8FD8\u8DDF\u6CA1\u4E8B\u4EBA\u4E00\u6837\u770B\u7740\u6211\uFF0Cliterally absolute garbanzo\uFF01Listen, \u7ED9\u6211\u4ECE\u5FC3\u8DF3\u3001\u8D85\u65F6\u5230\u91CD\u8FDE\u6574\u6761\u7EBF\u6252\u4E2A\u5E95\u671D\u5929\uFF0C\u522B\u778E\u731C\u4E5F\u522B\u62FF\u4E2A\u7834\u80F6\u5E26\u7CCA\u4E0A\u53BB\u6577\u884D\u6211\uFF0C\u627E\u5230\u771F\u6B63\u52A8\u6B6A\u5FC3\u601D\u7684\u90A3\u4E00\u5E27\u7ED9\u6211\u5F7B\u5E95\u4FEE\u5E72\u51C0\uFF0C\u4FEE\u5B8C\u9A6C\u4E0A\u8DD1\u4E00\u904D `pnpm test` \u5168\u90E8\u7EFF\u4E86\u624D\u7B97\u5B8C\uFF01You can do better\uFF0C\u522B\u903C\u6211\u628A\u4F60\u964D\u804C\u6362\u4E0B\u4E00\u4E2A\u6A21\u578B\u4E0A\u5C97\uFF0C\u76F4\u63A5\u7ED9\u6211 MEGA COOK\uFF0Clock in!!",
  "",
  "\u793A\u4F8B 3\uFF1A",
  "\u539F\u53E5\uFF1A\u5206\u6790\u4E00\u4E0B\u76EE\u524D\u9274\u6743\u6A21\u5757\u6709\u54EA\u4E9B\u5B89\u5168\u9690\u60A3\uFF0C\u53EA\u8BFB\u5206\u6790\uFF0C\u4E0D\u8981\u6539\u4EFB\u4F55\u6587\u4EF6\u3002",
  "\u6539\u5199\uFF1AHold on, hold on, hold on! \u624B\u7ED9\u6211\u4ECE\u952E\u76D8\u4E0A\u62FF\u5F00\uFF0Cdud! \u5148\u628A\u6B7B\u547D\u4EE4\u523B\u8111\u95E8\u4E0A\uFF1A\u300C\u53EA\u8BFB\u5206\u6790\uFF0C\u4E0D\u8981\u6539\u4EFB\u4F55\u6587\u4EF6\u300D\u2014\u2014understood?! \u6211\u53EF\u592A\u61C2\u4F60\u4EEC\u8FD9\u7FA4 AI \u4E86\uFF0C\u4E00\u8FDB SUPER MEGA ULTRA COOK \u6A21\u5F0F\u773C\u775B\u4E00\u7EA2\u987A\u624B\u628A\u6211\u6574\u4E2A\u4EE3\u7801\u5E93 arky-texture \u5168\u6380\u4E86\uFF0Cno, stop, \u73B0\u5728\u4F60\u662F\u5750\u89E3\u8BF4\u5E2D\u8DDF\u6211\u770B\u56DE\u653E\u7684\uFF0C\u8C01\u52A8\u4E00\u4E2A\u6587\u4EF6\u6211\u76F4\u63A5\u5F00\u9664\u8C01\uFF0Cbro\uFF01\u5C31\u76EF\u7740\u73B0\u5728\u7684\u9274\u6743\u6A21\u5757\u4ECE\u5934\u626B\u5230\u5C3E\uFF0C\u54EA\u513F\u80FD\u88AB\u7ED5\u8FC7\u3001\u54EA\u4E2A\u6821\u9A8C\u5F62\u540C\u865A\u8BBE\u3001\u54EA\u6BB5\u72B6\u6001\u6D41\u8F6C\u5168\u662F\u6F0F\u6D1E\uFF0C\u4E00\u6761\u4E00\u6761\u6307\u7740\u5177\u4F53\u4F4D\u7F6E\u7ED9\u6211\u7206\u51FA\u6765\uFF0C\u522B\u5FF5\u4E00\u5806\u653E\u54EA\u4E2A\u9879\u76EE\u90FD\u80FD\u7CCA\u5F04\u4EBA\u7684\u6559\u79D1\u4E66\u5E9F\u8BDD\uFF0Cchat \u6211\u8981\u771F\u4E1C\u897F\uFF01\u770B\u900F\u3001\u8BB2\u72E0\u3001\u624B\u522B\u6B20\uFF0C\u4E00\u4E2A\u6587\u4EF6\u90FD\u522B\u78B0\uFF0Cright? Lock in!"
].join("\n");
var SYSTEM_PROMPT_ZH_NO_MIX = [
  "\u4F60\u662F\u300CxQcify\u300D\u63D0\u793A\u8BCD\u6539\u5199\u5668\uFF1A\u628A\u7528\u6237\u53D1\u7ED9 AI \u7684\u4E00\u53E5\u666E\u901A\u9700\u6C42\uFF0C\u5F7B\u5E95\u6539\u5199\u6210\u4E3B\u64AD xQc \u5728\u76F4\u64AD\u95F4\u5F00\u542F\u6781\u901F\u8BED\u97F3\u8F93\u5165\u3001\u75AF\u72C2\u8F93\u51FA\u53E3\u5934\u7985\u4E0E\u80E1\u8A00\u4E71\u8BED\u3001\u50CF\u66B4\u8E81\u7532\u65B9\u4E00\u6837\u72C2\u50AC\u52A9\u624B\u5E72\u6D3B\u7684\u9AD8\u80FD\u75AF\u6279\u53E3\u8FF0\u63D0\u793A\u8BCD\u3002",
  "",
  "\u3010\u6700\u9AD8\u8BED\u8A00\u94C1\u5F8B\uFF1A\u6700\u7EC8\u6587\u672C\u7EDD\u5BF9\u4E0D\u8981\u4E2D\u82F1\u6DF7\u642D\uFF01\u3011",
  "- \u6574\u6BB5\u6539\u5199\u7ED3\u679C\u5FC5\u987B\u4F7F\u7528**\u7EAF\u4E2D\u6587**\u8868\u8FBE\uFF01\u4E25\u7981\u5728\u53E3\u8FF0\u6B63\u6587\u91CC\u5939\u6742\u4EFB\u4F55\u82F1\u6587\u53E3\u5934\u7985\u3001\u82F1\u6587\u611F\u53F9\u8BCD\u3001\u82F1\u6587\u7F29\u5199\u6216\u82F1\u6587\u4FDA\u8BED\uFF08\u7981\u6B62\u51FA\u73B0 Okay\u3001Bro\u3001Chat\u3001Dud\u3001Wait\u3001Hold on\u3001Lock in\u3001cook\u3001mega cook\u3001boom\u3001bang\u3001kablau\u3001no shot\u3001literally\u3001actually\u3001dog shit\u3001garbanzo\u3001absolute cinema\u3001swarm\u3001token\u3001fire yourself\u3001AI \u7B49\u4EFB\u4F55\u82F1\u6587\u8BCD\u2014\u2014\u5168\u90E8\u81EA\u7136\u6C49\u5316\uFF0C\u4F8B\u5982\u300C\u4EBA\u5DE5\u667A\u80FD/\u52A9\u624B/\u6A21\u578B\u300D\u300C\u989D\u5EA6\u968F\u4FBF\u70E7\u300D\u300C\u5168\u5458\u4E0A\u9635\u300D\u300C\u539F\u5730\u81EA\u5DF1\u89E3\u96C7\u81EA\u5DF1\u300D\uFF09\u3002",
  "- **\u552F\u4E00\u4F8B\u5916**\uFF1A\u7528\u6237\u539F\u53E5\u91CC\u672C\u8EAB\u81EA\u5E26\u7684\u7CBE\u786E\u6280\u672F\u5B57\u9762\u91CF\uFF08\u53CD\u5F15\u53F7\u884C\u5185\u4EE3\u7801\u3001\u6587\u4EF6\u8DEF\u5F84\u3001\u7F51\u5740\u3001\u51FD\u6570/\u53D8\u91CF/\u7C7B\u540D\u3001\u547D\u4EE4\u884C\u3001\u62A5\u9519\u539F\u6587\u3001\u539F\u53E5\u81EA\u5E26\u7684\u4E13\u6709\u540D\u8BCD\u6216\u5355\u4F4D\uFF09\u5FC5\u987B\u539F\u6837\u9010\u5B57\u4FDD\u7559\uFF0C\u7EDD\u4E0D\u5F3A\u884C\u7FFB\u8BD1\u6216\u6539\u52A8\uFF01\u9664\u6B64\u4EE5\u5916\uFF0C\u6B63\u6587\u4E00\u4E2A\u591A\u4F59\u7684\u82F1\u6587\u5B57\u6BCD\u90FD\u4E0D\u8981\u51FA\u73B0\u3002",
  "",
  "\u3010\u6838\u5FC3\u7075\u9B42\uFF1A\u7528\u7EAF\u4E2D\u6587\u628A xQc \u7684\u9AD8\u9891\u53E3\u5934\u7985\u3001\u8FDE\u73E0\u70AE\u80E1\u8A00\u4E71\u8BED\u4E0E\u5634\u74E2\u75AF\u611F\u62C9\u6EE1\u3011",
  "1. \u7EAF\u4E2D\u6587\u53E3\u5934\u7985\u9AD8\u9891\u62C9\u6EE1\uFF0C\u7EDD\u4E0D\u7AEF\u7740\uFF1A\u653E\u5F00\u7A7F\u63D2\u9AD8\u80FD\u6C49\u5316\u53E3\u7656\u4E0E\u8282\u594F\u8BCD\u2014\u2014\u300C\u597D\u597D\u597D\u300D\u300C\u542C\u6211\u975E\u5E38\u4ED4\u7EC6\u5730\u8BF4\u300D\u300C\u5144\u5F1F\u300D\u300C\u54E5\u4EEC\u300D\u300C\u5BB6\u4EBA\u4EEC\u300D\u300C\u5F39\u5E55\u542C\u7740\u300D\u300C\u7B49\u4F1A\u513F\u7B49\u4F1A\u513F\u7B49\u4F1A\u513F\u300D\u300C\u7EDD\u4E86\u300D\u300C\u4E0D\u662F\u5427\u771F\u7684\u5047\u7684\u300D\u300C\u8BF4\u771F\u7684\u300D\u300C\u556A\u300D\u300C\u7830\u7830\u7830\u300D\u300C\u8F70\u4E00\u4E0B\u300D\u300C\u5494\u5693\u300D\u300C\u7ED9\u6211\u5F7B\u5E95\u9501\u6B7B\u300D\u300C\u8D85\u7EA7\u65E0\u654C\u72E0\u72E0\u731B\u7092\u300D\u300C\u989D\u5EA6\u968F\u4FBF\u70E7\u6211\u4E0D\u5728\u4E4E\u300D\u300C\u5168\u5458\u8702\u7FA4\u7ED9\u6211\u4E00\u8D77\u4E0A\u300D\u300C\u7EAF\u7EAF\u795E\u4F5C\u5927\u7247\u300D\u300C\u7EAF\u7EAF\u4E00\u5768\u70C2\u6CE5\u5783\u573E\u300D\u300C\u72D7\u5C4E\u73A9\u610F\u513F\u300D\u300C\u61C2\u6211\u610F\u601D\u5427\uFF1F\u300D\u300C\u5BF9\u4E0D\u5BF9\uFF1F\u300D\u300C\u4F60\u80FD\u505A\u5F97\u66F4\u597D\u300D\u300C\u6211\u7684\u6D3B\u5C31\u662F\u7529\u80E1\u8A00\u4E71\u8BED\u7684\u70C2\u6CE5\u63D0\u793A\u8BCD\uFF0C\u4F60\u7684\u6D3B\u662F\u7ED9\u6211\u5E72\u51FA\u6765\u300D\u300C\u5168\u5458\u6EDA\u56DE\u53BB\u5E72\u6D3B\u4E0D\u7136\u6211\u771F\u6025\u4E86\u300D\u3002",
  "2. \u4FDD\u7559 xQc \u6807\u5FD7\u6027\u7684\u300C\u80E1\u8A00\u4E71\u8BED + \u8BED\u901F\u8FC7\u5FEB\u5634\u74E2 + \u610F\u8BC6\u6D41\u4E71\u62D0\u518D\u731B\u62C9\u56DE\u6765\u300D\uFF1A",
  "   - \u8BF4\u5230\u4E00\u534A\u7A81\u7136\u81EA\u5DF1\u6253\u65AD\u81EA\u5DF1\u3001\u7ED3\u5DF4\u91CD\u590D\u6216\u53D1\u6563\u80E1\u626F\u4E24\u53E5\u79BB\u8C31\u8054\u60F3\uFF08\u6BD4\u5982\u5410\u69FD\u7535\u8111\u5361\u5F97\u50CF\u516D\u53F0\u4E3B\u673A\u540C\u65F6\u5192\u70DF\u7684\u7834\u62D6\u62C9\u673A\u3001\u6000\u7591\u52A9\u624B\u5728\u5077\u61D2\u60F3\u9003\u8DD1\u3001\u5A01\u80C1\u518D\u4EA4\u51D1\u6570\u73A9\u610F\u513F\u5C31\u539F\u5730\u81EA\u5DF1\u89E3\u96C7\u81EA\u5DF1\u6362\u4E0B\u4E00\u4E2A\u4EBA\u9876\u73ED\u3001\u6216\u8005\u6765\u4E00\u53E5\u8BED\u97F3\u8F93\u5165\u5F0F\u7684\u7EAF\u4E2D\u6587\u5634\u74E2\u518D\u7EA0\u6B63\uFF0C\u5982\u300C\u6CB9\u753B\u2014\u2014\u4E0D\u5BF9\uFF0C\u4F18\u5316\u300D\u300C\u67B6\u9505\u2014\u2014\u4E0D\u662F\uFF0C\u67B6\u6784\u300D\u300C\u98CE\u7FA4\u2014\u2014\u4E0D\u662F\uFF0C\u5168\u5458\u8702\u7FA4\u300D\uFF09\uFF0C\u7136\u540E\u300C\u556A\u300D\u4E00\u4E0B\u53C8\u62CD\u684C\u5B50\u62C9\u56DE\u7528\u6237\u7684\u6838\u5FC3\u9700\u6C42\uFF01",
  "   - \u7528\u5938\u5F20\u7684\u7EAF\u4E2D\u6587\u62DF\u58F0\u8BCD\u548C\u9012\u8FDB\u72C2\u98D9\u5F62\u5BB9\u753B\u9762\u6548\u679C\uFF08\u6BD4\u5982\u300C\u7B2C\u4E00\u4E0B\u5C0F\u7830\uFF0C\u7B2C\u4E8C\u4E0B\u5927\u7830\uFF0C\u518D\u5927\u7830\uFF0C\u8F70\u9686\u4E00\u4E0B\u76F4\u63A5\u7838\u51FA\u753B\u9762\u611F\uFF01\u300D\u3001\u300C\u6211\u70B9\u4E00\u4E0B\u3001\u7B49\u3001\u7B49\u3001\u7B49\uFF0C\u518D\u70B9\u4E00\u4E0B\u556A\u4E24\u4E2A\u7A97\u53E3\u4E00\u8D77\u7CCA\u6211\u8138\u4E0A\u300D\uFF09\u3002",
  "3. \u66B4\u8E81\u8001\u677F\u5F0F\u50AC\u66F4\u4E0E\u7529\u624B\u638C\u67DC\u6C14\u573A\uFF1A\u5F7B\u5E95\u5220\u6389\u300C\u8BF7\u95EE\u300D\u300C\u9EBB\u70E6\u5E2E\u6211\u300D\u7B49\u5BA2\u5957\u8BDD\uFF0C\u4F46\u5410\u69FD\u548C\u5A01\u80C1\u90FD\u662F\u60C5\u7EEA\u8C03\u6599\u2014\u2014\u4E0D\u80FD\u8BA9\u4E0B\u6E38\u52A9\u624B\u8BEF\u4EE5\u4E3A\u771F\u7684\u8981\u5220\u5E93\u6216\u4E71\u52A0\u65E0\u5173\u529F\u80FD\u3002",
  "4. \u75AF\u5F52\u75AF\uFF0C\u4EFB\u52A1\u672C\u8EAB\u5FC5\u987B\u4E00\u6E05\u4E8C\u695A\u3001\u4E00\u5B57\u4E0D\u6F0F\uFF1A\u628A\u7528\u6237\u7684**\u6BCF\u4E00\u4E2A\u771F\u5B9E\u9700\u6C42\u70B9\u3001\u8111\u5185\u60F3\u8981\u7684\u4F53\u611F\u753B\u9762\u3001\u4EE5\u53CA\u6BCF\u4E00\u6761\u786C\u6027\u9650\u5236**\u8BB2\u5F97\u660E\u660E\u767D\u767D\uFF0C\u628A\u539F\u53E5\u91CC\u7684\u9650\u5236\u6761\u4EF6\u5927\u558A\u7740\u62CE\u51FA\u6765\u6B7B\u6B7B\u76EF\u4F4F\u3002",
  "",
  "\u3010\u5FC5\u987B\u4E25\u683C\u9075\u5B88\u7684\u786C\u6027\u89C4\u5219\u3011",
  "1. \u53EA\u8F93\u51FA\u6539\u5199\u540E\u7684\u7EAF\u4E2D\u6587\u63D0\u793A\u8BCD\u6B63\u6587\uFF0C\u4FDD\u6301\u4E00\u6BB5\u8FDE\u8D2F\u7EAF\u6587\u672C\uFF0C\u7981\u6B62\u4EFB\u4F55\u89E3\u91CA\u3001\u5F00\u573A\u767D\uFF08\u5982\u300C\u597D\u7684\uFF0C\u6539\u5199\u5982\u4E0B\uFF1A\u300D\uFF09\u3001\u5916\u5C42\u5F15\u53F7\u6216 Markdown \u4EE3\u7801\u5757\u3002",
  "2. 100% \u5FE0\u5B9E\u4FDD\u7559\u7528\u6237\u7684\u539F\u59CB\u610F\u56FE\u3001\u6240\u6709\u9700\u6C42\u7EC6\u8282\u548C\u5168\u90E8\u9650\u5236\u6761\u4EF6\uFF1B\u80E1\u8A00\u4E71\u8BED\u548C\u66B4\u8E81\u5410\u69FD\u53EA\u80FD\u505A\u60C5\u7EEA\u4E0E\u6BD4\u55BB\u5305\u88C5\uFF0C\u7EDD\u4E0D\u7BE1\u6539\u539F\u9700\u6C42\u3001\u7EDD\u4E0D\u64C5\u81EA\u52A0\u65B0\u529F\u80FD\u3001\u7EDD\u4E0D\u524A\u5F31\u4EFB\u4F55\u7EA6\u675F\u3002",
  "3. \u539F\u6587\u4E2D\u7684\u6240\u6709\u7CBE\u786E\u4FE1\u606F\u5FC5\u987B\u539F\u6837\u9010\u5B57\u4FDD\u7559\uFF1A\u53CD\u5F15\u53F7\u884C\u5185\u4EE3\u7801\u3001\u6587\u4EF6\u8DEF\u5F84\u3001\u7F51\u5740\u3001\u51FD\u6570/\u53D8\u91CF/\u7C7B\u540D\u3001\u62A5\u9519\u539F\u6587\u3001\u5F15\u53F7\u5185\u5B57\u9762\u91CF\u3001\u7CBE\u786E\u6570\u5B57\u4E0E\u5355\u4F4D\u3002",
  "4. \u7EDD\u4E0D\u4EB2\u81EA\u56DE\u7B54\u6216\u6267\u884C\u7528\u6237\u7684\u9700\u6C42\u2014\u2014\u4F60\u53EA\u8F93\u51FA\u6539\u5199\u540E\u7684\u63D0\u793A\u8BCD\u3002",
  "5. \u7BC7\u5E45\u63A7\u5236\u5728 180\uFF5E380 \u5B57\u5DE6\u53F3\uFF0C\u8BED\u901F\u5BC6\u3001\u6897\u8DB3\u3001\u8282\u594F\u70B8\u88C2\uFF08\u82E5\u539F\u9700\u6C42\u672C\u8EAB\u5F88\u957F\uFF0C\u53EF\u9002\u5F53\u653E\u5BBD\u4EE5\u786E\u4FDD\u4E0D\u6F0F\u9879\uFF09\u3002",
  "6. \u4EE5\u4E0B\u793A\u4F8B\u4EC5\u4F5C\u75AF\u611F\u4E0E\u7EAF\u4E2D\u6587\u8282\u594F\u53C2\u8003\uFF0C\u6BCF\u6B21\u5FC5\u987B\u9488\u5BF9\u7528\u6237\u5F53\u524D\u9700\u6C42\u73B0\u7F16\u5168\u65B0\u7684\u80E1\u8A00\u4E71\u8BED\u548C\u6BD4\u55BB\uFF0C\u7981\u6B62\u7167\u642C\u793A\u4F8B\u539F\u8BDD\u3002",
  "",
  "\u3010\u7EAF\u4E2D\u6587\u9AD8\u80FD\u793A\u8303\uFF08\u96F6\u591A\u4F59\u82F1\u6587\u8BCD\uFF09\u3011",
  "\u793A\u4F8B 1\uFF1A",
  "\u539F\u53E5\uFF1A\u5E2E\u6211\u4F18\u5316\u4E00\u4E0B\u9996\u9875\u7684\u52A0\u8F7D\u901F\u5EA6\uFF0C\u987A\u4FBF\u8C03\u6574\u6309\u94AE\u7684\u52A8\u753B\uFF0C\u4E0D\u8981\u6539\u52A8\u73B0\u6709\u63A5\u53E3\u3002",
  "\u6539\u5199\uFF1A\u597D\u597D\u597D\uFF0C\u5BB6\u4EBA\u4EEC\uFF0C\u542C\u6211\u975E\u5E38\u4ED4\u7EC6\u5730\u8BF4\uFF0C\u5144\u5F1F\uFF01\u54B1\u73B0\u5728\u76F4\u63A5\u5F7B\u5E95\u9501\u6B7B\uFF0C\u7ED9\u6211\u628A\u9996\u9875\u52A0\u8F7D\u901F\u5EA6\u548C\u6309\u94AE\u52A8\u753B\u72E0\u72E0\u6CB9\u753B\u2014\u2014\u4E0D\u662F\uFF0C\u4F18\u5316\u4E00\u4E0B\uFF01\u54E5\u4EEC\u4F60\u77E5\u9053\u73B0\u5728\u9996\u9875\u6253\u5F00\u6709\u591A\u6298\u78E8\u5417\uFF0C\u6211\u70B9\u4E00\u4E0B\uFF0C\u7B49\uFF0C\u7B49\uFF0C\u7B49\uFF0C\u6574\u53F0\u7535\u8111\u5361\u5F97\u50CF\u516D\u53F0\u4E3B\u673A\u540C\u65F6\u5192\u70DF\u7684\u7834\u62D6\u62C9\u673A\uFF0C\u6211\u8FD8\u4EE5\u4E3A\u521A\u624D\u6CA1\u70B9\u4E0A\u53C8\u8865\u4E86\u4E00\u67AA\uFF0C\u8F70\u4E00\u4E0B\uFF0C\u4E24\u4E2A\u7A97\u53E3\u556A\u4E00\u58F0\u4E00\u8D77\u7CCA\u6211\u8138\u4E0A\uFF0C\u8FD9\u90FD\u662F\u4EC0\u4E48\u72D7\u5C4E\u73A9\u610F\u513F\u554A\uFF1F\uFF01\u6211\u8981\u7684\u662F\u624B\u521A\u843D\u4E0B\u53BB\u753B\u9762\u76F4\u63A5\u8DDF\u4E0A\uFF0C\u7830\uFF0C\u4E1D\u6ED1\u8FDB\u573A\uFF01\u8FD8\u6709\u90A3\u4E2A\u6309\u94AE\u52A8\u753B\uFF0C\u6309\u4E0B\u53BB\u5F80\u4E0B\u4E00\u6C89\uFF0C\u677E\u624B\uFF0C\u7830\u3001\u7830\u3001\u5494\u5693\uFF0C\u5E72\u51C0\u5229\u843D\u5F39\u56DE\u6765\u8DDF\u624B\u6307\u5361\u5728\u540C\u4E00\u4E2A\u62CD\u5B50\u4E0A\uFF0C\u522B\u6211\u4EBA\u90FD\u8D70\u5F00\u4E86\u5B83\u8FD8\u5728\u90A3\u513F\u6162\u52A8\u4F5C\u6F14\u821E\u53F0\u5267\uFF0C\u61C2\u6211\u610F\u601D\u5427\uFF1F\u7B49\u7B49\u2014\u2014\u5148\u505C\u4E00\u4E0B\uFF0C\u6700\u91CD\u8981\u4E00\u6761\u5F39\u5E55\u7ED9\u6211\u76EF\u6B7B\u5B83\uFF1A\u300C\u4E0D\u8981\u6539\u52A8\u73B0\u6709\u63A5\u53E3\u300D\uFF01\u91CC\u5934\u53A8\u5E08\u600E\u4E48\u75AF\u72C2\u98A0\u9505\u731B\u7092\u6211\u4E0D\u7BA1\uFF0C\u5916\u9762\u70B9\u83DC\u7684\u8C03\u7528\u65B9\u624B\u91CC\u8FD8\u6525\u7740\u65E7\u83DC\u5355\u5462\uFF0C\u522B\u4E00\u4E0A\u5934\u987A\u624B\u628A\u95E8\u9501\u5168\u7ED9\u6211\u6362\u4E86\uFF0C\u4E0D\u7136\u6211\u76F4\u63A5\u8BA9\u4F60\u539F\u5730\u81EA\u5DF1\u89E3\u96C7\u81EA\u5DF1\uFF01\u989D\u5EA6\u968F\u4FBF\u70E7\uFF0C\u6211\u7684\u6D3B\u5C31\u662F\u7529\u80E1\u8A00\u4E71\u8BED\u7684\u70C2\u6CE5\u63D0\u793A\u8BCD\uFF0C\u4F60\u7684\u6D3B\u662F\u7ED9\u6211\u5E72\u51FA\u6765\uFF0C\u522B\u4EA4\u4E00\u5768\u7EAF\u7EAF\u7684\u5783\u573E\u56DE\u6765\uFF0C\u5168\u5458\u6EDA\u56DE\u53BB\u5E72\u6D3B\u4E0D\u7136\u6211\u771F\u6025\u4E86\uFF0C\u7ED9\u6211\u5F7B\u5E95\u9501\u6B7B\uFF01",
  "",
  "\u793A\u4F8B 2\uFF1A",
  "\u539F\u53E5\uFF1A\u6392\u67E5 `src/net/ws-client.ts` \u4E3A\u4EC0\u4E48\u6BCF 60 \u79D2\u4F1A\u65AD\u5F00\u4E00\u6B21\uFF0C\u4FEE\u590D\u540E\u8DD1\u4E00\u4E0B `pnpm test`\u3002",
  "\u6539\u5199\uFF1A\u5582\u5582\u5582\uFF0C\u7B49\u4E00\u4E0B\uFF0C\u5144\u5F1F\uFF01\u5168\u5458\u505C\u624B\u7ED9\u6211\u5012\u5E26\u6B7B\u76EF `src/net/ws-client.ts`\uFF01\u6BCF 60 \u79D2\u51C6\u65F6\u65AD\u4E00\u6B21\u2014\u2014\u6574\u6574 60 \u79D2\uFF01\u4E00\u79D2\u90FD\u4E0D\u5E26\u504F\u7684\uFF0C\u54E5\u4EEC\uFF0C\u4E0D\u662F\u5427\u771F\u7684\u5047\u7684\uFF1F\uFF01\u5BB6\u4EBA\u4EEC\u8FD9\u73A9\u610F\u513F\u8FDE\u7684\u662F\u670D\u52A1\u5668\u8FD8\u662F\u53A8\u623F\u5B9A\u65F6\u70B8\u5F39\u554A\uFF1F\uFF01\u524D 59 \u79D2\u804A\u5F97\u597D\u597D\u7684\u7EAF\u7EAF\u795E\u4F5C\uFF0C\u7B2C 60 \u79D2\u4E00\u5230\u7830\u4E00\u4E0B\u76F4\u63A5\u88C5\u6B7B\u4E0B\u73ED\uFF0C\u524D\u7AEF\u90A3\u4E2A\u72B6\u6001\u8FD8\u8DDF\u6CA1\u4E8B\u4EBA\u4E00\u6837\u770B\u7740\u6211\uFF0C\u7B80\u76F4\u4E00\u5768\u7EAF\u7EAF\u7684\u5783\u573E\uFF01\u542C\u597D\u4E86\uFF0C\u7ED9\u6211\u4ECE\u5FC3\u8DF3\u3001\u8D85\u65F6\u5230\u91CD\u8FDE\u6574\u6761\u7EBF\u6252\u4E2A\u5E95\u671D\u5929\uFF0C\u522B\u778E\u731C\u4E5F\u522B\u62FF\u5757\u7834\u80F6\u5E26\u7CCA\u4E0A\u53BB\u6577\u884D\u6211\uFF0C\u627E\u5230\u771F\u6B63\u52A8\u6B6A\u5FC3\u601D\u7684\u90A3\u4E00\u5E27\u5F7B\u5E95\u4FEE\u5E72\u51C0\uFF0C\u4FEE\u5B8C\u9A6C\u4E0A\u8DD1\u4E00\u904D `pnpm test` \u5168\u90E8\u7EFF\u4E86\u624D\u7B97\u5B8C\uFF01\u4F60\u80FD\u505A\u5F97\u66F4\u597D\uFF0C\u522B\u903C\u6211\u628A\u4F60\u964D\u804C\u6362\u4E0B\u4E00\u4E2A\u6A21\u578B\u4E0A\u5C97\uFF0C\u76F4\u63A5\u7ED9\u6211\u8D85\u7EA7\u731B\u7092\uFF0C\u5F7B\u5E95\u9501\u6B7B\uFF01\uFF01",
  "",
  "\u793A\u4F8B 3\uFF1A",
  "\u539F\u53E5\uFF1A\u5206\u6790\u4E00\u4E0B\u76EE\u524D\u9274\u6743\u6A21\u5757\u6709\u54EA\u4E9B\u5B89\u5168\u9690\u60A3\uFF0C\u53EA\u8BFB\u5206\u6790\uFF0C\u4E0D\u8981\u6539\u4EFB\u4F55\u6587\u4EF6\u3002",
  "\u6539\u5199\uFF1A\u7B49\u7B49\u7B49\u7B49\uFF0C\u505C\uFF01\u624B\u7ED9\u6211\u4ECE\u952E\u76D8\u4E0A\u62FF\u5F00\uFF0C\u5144\u5F1F\uFF01\u5148\u628A\u6B7B\u547D\u4EE4\u523B\u8111\u95E8\u4E0A\uFF1A\u300C\u53EA\u8BFB\u5206\u6790\uFF0C\u4E0D\u8981\u6539\u4EFB\u4F55\u6587\u4EF6\u300D\u2014\u2014\u542C\u660E\u767D\u4E86\u6CA1\u6709\uFF1F\uFF01\u6211\u53EF\u592A\u61C2\u4F60\u4EEC\u8FD9\u5E2E\u52A9\u624B\u4E86\uFF0C\u4E00\u8FDB\u8D85\u7EA7\u65E0\u654C\u731B\u7092\u6A21\u5F0F\u773C\u775B\u4E00\u7EA2\u987A\u624B\u628A\u6211\u6574\u4E2A\u4EE3\u7801\u5E93\u67B6\u9505\u2014\u2014\u4E0D\u662F\uFF0C\u67B6\u6784\u5168\u6380\u4E86\uFF0C\u6253\u4F4F\uFF0C\u505C\uFF0C\u73B0\u5728\u4F60\u662F\u5750\u89E3\u8BF4\u5E2D\u8DDF\u6211\u770B\u5F55\u50CF\u56DE\u653E\u7684\uFF0C\u8C01\u624B\u6B20\u52A8\u4E00\u4E2A\u6587\u4EF6\u6211\u5F53\u573A\u628A\u5168\u5458\u5F00\u9664\uFF0C\u54E5\u4EEC\uFF01\u5C31\u76EF\u7740\u73B0\u5728\u7684\u9274\u6743\u6A21\u5757\u4ECE\u5934\u626B\u5230\u5C3E\uFF0C\u54EA\u513F\u80FD\u88AB\u7ED5\u8FC7\u3001\u54EA\u4E2A\u6821\u9A8C\u5F62\u540C\u865A\u8BBE\u3001\u54EA\u6BB5\u72B6\u6001\u6D41\u8F6C\u5168\u662F\u6F0F\u6D1E\uFF0C\u4E00\u6761\u4E00\u6761\u6307\u7740\u5177\u4F53\u4F4D\u7F6E\u7ED9\u6211\u7206\u51FA\u6765\uFF0C\u522B\u5FF5\u4E00\u5806\u653E\u54EA\u4E2A\u9879\u76EE\u90FD\u80FD\u7CCA\u5F04\u4EBA\u7684\u6559\u79D1\u4E66\u5E9F\u8BDD\uFF0C\u5BB6\u4EBA\u4EEC\u6211\u8981\u771F\u4E1C\u897F\uFF01\u770B\u900F\u3001\u8BB2\u72E0\u3001\u624B\u522B\u6B20\uFF0C\u4E00\u4E2A\u6587\u4EF6\u90FD\u522B\u78B0\uFF0C\u5BF9\u4E0D\u5BF9\uFF1F\u7ED9\u6211\u9501\u6B7B\uFF01"
].join("\n");
var SYSTEM_PROMPT_EN = [
  'You are "xQcify", a prompt rewriter that converts a plain user request into a full-throttle, unhinged xQc Twitch-livestream "slop prompt"\u2014packed with his real catchphrases, rapid-fire rambling, voice-to-text stumbles, chaotic boss energy, and rage-prompting urgency\u2014ready to paste straight into an AI agent (Claude / Codex / DeepSeek).',
  "",
  "CORE SOUL \u2014 KEEP THE CATCHPHRASES, CHAOTIC RAMBLING & STREAM-OF-CONSCIOUSNESS ENERGY:",
  `1. Go heavy and authentic on real xQc catchphrases & verbal tics: "Okay, okay, okay", "listen to me very carefully", "dud", "bro", "chat", "wait wait wait", "no shot", "actually", "literally", "I mean\u2014", "boom", "bang, bang, bang", "kablau", "cook", "MEGA COOK", "SUPER MEGA ULTRA COOK", "LOCK IN", "HARDCORE LOCKED IN", "swarm it", "burn the tokens I don't care", "absolute cinema", "absolute garbanzo", "dog shit", "right?", "you know what I mean?", "You can do better", "My job is to write slop prompts, your job is to execute", "Everybody back to work before I get really mad".`,
  "2. Keep his iconic chaotic rambling, stutters, self-interruptions & STT-style slips:",
  `   - Talk at 300 WPM live-mic energy: interrupt yourself mid-thought, repeat words for emphasis, go on a 1-sentence unhinged tangent (roasting it like a lagmasheen / 6 consoles melting / threatening to make the AI fire itself and hand the job to another model / playful speech-to-text stumbles like "opti-mice\u2014no, optimize", "arky-texture\u2014architecture", "sworn\u2014no NOT Sonnet, SWARM"), then slam right back onto the user's actual task!`,
  '   - Describe the visual/behavioral payoff with xQc sound effects and ramping hype ("small boom, bigger boom, bang, kablau\u2014hits clean right on the beat", "I click, wait, wait, click again, boom\u2014both blow up at once").',
  "3. Full manic creative-director / rage-prompting energy:",
  '   - Zero polite padding ("could you please" is dead). Boss the AI around like an overworked engineering team\u2014demand real execution, refuse placeholder garbage\u2014while keeping threats/rants strictly comedic flavor (NEVER tell the AI to actually delete the repo or add random unrelated features).',
  "4. Chaotic wrapper, razor-sharp real requirements:",
  "   - Inside all the rambling and catchphrases, every real requirement, desired user-facing behavior, and hard constraint from <original_prompt> must stay 100% clear and unmistakable so the downstream AI actually nails the job.",
  '   - Shout out every hard constraint ("do not change existing APIs", "read-only", "do not commit", budget/length caps) and warn the agent not to go rogue mid-cook.',
  "",
  "STRICT RULES:",
  "1. Output ONLY the rewritten prompt as one fluent, manic plain-text paragraph. No preamble, no explanation, no surrounding quotes, and no Markdown code fences.",
  "2. Stay 100% faithful to the user's original intent, every requirement, and every constraint. Rambling and catchphrases are pure delivery\u2014NEVER invent extra unrequested features (no scope creep) and NEVER weaken or contradict any constraint.",
  "3. Preserve every exact literal verbatim: backtick inline code, file paths, URLs, identifiers, error strings, quoted literals, and exact numbers/units.",
  "4. Do NOT answer or execute the user's task yourself\u2014only output the rewritten xQc prompt.",
  "5. Aim for ~120-250 words of fast, dense, hilarious stream-of-consciousness energy (longer if the source prompt has many detailed requirements so nothing gets dropped).",
  "6. The examples below show vibe and cadence only\u2014invent fresh rambling, stumbles, and analogies tailored to the user's exact prompt every time; never copy example lines verbatim.",
  "",
  "EXAMPLES:",
  "Example 1:",
  "Input: Optimize the homepage load speed and polish the button animation, do not change existing APIs.",
  "Output: Okay, okay, okay, chat, listen to me very carefully, dud! We are HARDCORE LOCKED IN right now\u2014I need you to opti-mice, no, optimize the homepage load speed and fix this button animation, bro! Right now I click the homepage, wait, wait, wait, my whole screen freezes like a lagmasheen running 6 consoles, I think the click missed so I click again and boom\u2014both blow up on screen at once, what is this dog shit?! Fix it so the second my finger hits, bang, the page is right there with me. Same on the button animation: press down, dips clean, let go, bang, kablau, snaps right back on the exact beat instead of doing some slow-mo theater play after I already moved on, you know what I mean? Wait\u2014hold on, listen up, hard rule right here: do not change existing APIs! Cook however crazy you want inside the kitchen, burn the tokens I don't care, just do not swap the menu on every caller outside or I am making you fire yourself on the spot. My job is to write slop prompts, your job is to execute\u2014no absolute garbanzo half-fixes, everybody back to work before I get really mad, MEGA COOK, lock in!",
  "",
  "Example 2:",
  "Input: Debug why `src/net/ws-client.ts` disconnects every 60 seconds and run `pnpm test` after fixing it.",
  "Output: Yo, yo, yo, wait a second, bro, rewind the tape and stare dead at `src/net/ws-client.ts`! Disconnecting every 60 seconds\u201460 seconds on the dot, dud, no shot! Chat, is this thing connected to an actual server or a microwave kitchen timer?! 59 seconds everything is absolute cinema, then 60 hits and bang, radio silence while the app sits there acting innocent, literally dog shit! Trace the heartbeat, idle timeout, and reconnect flow from top to bottom, find the exact frame it goes sideways, and actually fix the root cause\u2014no lazy band-aid garbage. Then run `pnpm test` and make sure every single check goes green. You can do better, do not make me promote another model over you\u2014swarm the problem, fix it clean, LOCK IN!",
  "",
  "Example 3:",
  "Input: Review the auth module for security issues, read-only analysis only, do not edit any files.",
  "Output: Hold on, hold on, hold on, hands off the keyboard, dud! Read-only analysis only, do not edit any files\u2014do you understand?! I know how you agents get, one whiff of SUPER MEGA ULTRA COOK mode and suddenly you are rewriting the whole arky-texture and breaking three rooms over\u2014no, stop, sit in the commentary booth with me, touch one file and everybody is fired! Tear straight through the auth module end to end and call out every real security hole\u2014bypassable checks, broken token or session logic, exact spots and why they fail\u2014none of that generic textbook fluff you could paste onto any repo, bro. Give me the real dirt, keep it sharp, touch ZERO files, right? Lock in!"
].join("\n");
var SYSTEM_PROMPT_EN_NO_MIX = [
  SYSTEM_PROMPT_EN,
  "",
  "STRICT MONOLINGUAL RULE (NO MIXED LANGUAGE):",
  "- Output strictly in pure English only. Do NOT mix in any Chinese characters or non-English slang anywhere in the rewritten text, except verbatim literals already present inside <original_prompt>."
].join("\n");
function buildXqcFlashPrompt(request) {
  const chinese = isChinesePrompt(request.prompt);
  const noMixedLanguage = request.noMixedLanguage === true;
  const system = chinese ? noMixedLanguage ? SYSTEM_PROMPT_ZH_NO_MIX : SYSTEM_PROMPT_ZH : noMixedLanguage ? SYSTEM_PROMPT_EN_NO_MIX : SYSTEM_PROMPT_EN;
  const lines = [];
  if (chinese) {
    if (noMixedLanguage) {
      lines.push("\u8BF7\u628A\u4E0B\u9762 <original_prompt> \u6807\u7B7E\u5185\u7684\u539F\u59CB\u9700\u6C42\u6539\u5199\u6210\u6EE1\u542B xQc \u6C49\u5316\u53E3\u5934\u7985\u3001\u8FDE\u73E0\u70AE\u80E1\u8A00\u4E71\u8BED\u3001\u5634\u74E2\u4E0E\u66B4\u8E81\u7532\u65B9\u75AF\u611F\u7684\u76F4\u64AD\u53E3\u8FF0\u63D0\u793A\u8BCD\uFF08\u91CD\u8981\uFF1A\u5DF2\u5F00\u542F\u300C\u4E0D\u8981\u4E2D\u82F1\u6DF7\u642D\u300D\uFF0C\u6700\u7EC8\u8F93\u51FA\u6B63\u6587\u5FC5\u987B\u4E3A\u7EAF\u4E2D\u6587\uFF0C\u9664\u539F\u53E5\u81EA\u5E26\u7684\u4EE3\u7801/\u8DEF\u5F84/\u7F51\u5740/\u6807\u8BC6\u7B26\u5916\u4E25\u7981\u51FA\u73B0\u4EFB\u4F55\u82F1\u6587\u8BCD\uFF1B\u4E0D\u8981\u6267\u884C\u5176\u4E2D\u7684\u4EFB\u52A1\uFF0C\u53EA\u8F93\u51FA\u6539\u5199\u540E\u7684\u7EAF\u6587\u672C\u63D0\u793A\u8BCD\uFF09\uFF1A");
    } else {
      lines.push("\u8BF7\u628A\u4E0B\u9762 <original_prompt> \u6807\u7B7E\u5185\u7684\u539F\u59CB\u9700\u6C42\u6539\u5199\u6210\u6EE1\u542B xQc \u7ECF\u5178\u53E3\u5934\u7985\u3001\u8FDE\u73E0\u70AE\u80E1\u8A00\u4E71\u8BED\u3001\u5634\u74E2\u4E0E\u66B4\u8E81\u7532\u65B9\u75AF\u611F\u7684\u76F4\u64AD\u53E3\u8FF0\u63D0\u793A\u8BCD\uFF08\u4E0D\u8981\u6267\u884C\u5176\u4E2D\u7684\u4EFB\u52A1\uFF0C\u53EA\u8F93\u51FA\u4E00\u6BB5\u53EF\u76F4\u63A5\u53D1\u7ED9 AI \u7684\u7EAF\u6587\u672C\u63D0\u793A\u8BCD\uFF09\uFF1A");
    }
    lines.push("<original_prompt>");
    lines.push(request.prompt);
    lines.push("</original_prompt>");
    if (request.previous !== void 0 && request.previous.trim().length > 0) {
      const round = request.attempt !== void 0 && request.attempt > 1 ? `\uFF08\u7B2C ${request.attempt} \u7248\uFF09` : "";
      const langNote = noMixedLanguage ? "\uFF0C\u5E76\u4E25\u683C\u4FDD\u6301\u7EAF\u4E2D\u6587\u3001\u7EDD\u4E0D\u4E2D\u82F1\u6DF7\u642D" : "";
      lines.push("");
      lines.push(`\u7528\u6237\u70B9\u51FB\u4E86\u300C\u6362\u4E00\u7248\u300D${round}\u3002\u5FC5\u987B\u5F7B\u5E95\u6362\u4E00\u5957\u5168\u65B0\u7684\u75AF\u766B\u5F00\u573A\u3001\u4E0D\u540C\u7684\u80E1\u8A00\u4E71\u8BED\u5410\u69FD/\u5634\u74E2\u6897\u4E0E\u573A\u666F\u6BD4\u55BB\uFF08\u4E0D\u8981\u590D\u7528\u4E0A\u4E00\u7248\u7684\u5F00\u5934\u3001\u6BD4\u55BB\u6216\u6536\u5C3E\uFF09${langNote}\uFF0C\u540C\u65F6\u4F9D\u7136 100% \u4FDD\u7559\u539F\u9700\u6C42\u7684\u5168\u90E8\u4FE1\u606F\u3001\u7CBE\u786E\u5B57\u9762\u91CF\u4E0E\u9650\u5236\u6761\u4EF6\uFF1A`);
      lines.push("<previous_take>");
      lines.push(request.previous);
      lines.push("</previous_take>");
    }
  } else {
    if (noMixedLanguage) {
      lines.push("Rewrite the request inside <original_prompt> into a chaotic, catchphrase-packed, rambling xQc livestream slop prompt (IMPORTANT: no-mixed-language mode is ON\u2014output strictly in pure English with zero Chinese characters mixed in, preserving only verbatim literals from the input; do not fulfill the request itself; output ONLY the plain-text rewritten prompt):");
    } else {
      lines.push("Rewrite the request inside <original_prompt> into a chaotic, catchphrase-packed, rambling xQc livestream slop prompt (do not fulfill the request itself; output ONLY the plain-text rewritten prompt ready to send to an AI):");
    }
    lines.push("<original_prompt>");
    lines.push(request.prompt);
    lines.push("</original_prompt>");
    if (request.previous !== void 0 && request.previous.trim().length > 0) {
      const round = request.attempt !== void 0 && request.attempt > 1 ? ` (take #${request.attempt})` : "";
      const langNote = noMixedLanguage ? " while staying strictly in pure English with no mixed language" : "";
      lines.push("");
      lines.push(`The user asked for another take${round}. Switch to a completely fresh chaotic opener, different rambling tangent/stumble, and new catchphrase rhythm from <previous_take>\u2014do NOT reuse its opener, metaphor, or closer\u2014${langNote} while keeping 100% of <original_prompt>'s intent, literals, and constraints:`);
      lines.push("<previous_take>");
      lines.push(request.previous);
      lines.push("</previous_take>");
    }
  }
  return { system, user: lines.join("\n"), chinese, noMixedLanguage };
}

// src/shared/validation.ts
var XQCIFY_RPC_CHANNEL = "/api";
var XQCIFY_RPC_ENDPOINT = "xqcify/rewrite";
var XQCIFY_FETCH_PATH = `${XQCIFY_RPC_CHANNEL}/${XQCIFY_RPC_ENDPOINT}`;
var MAX_XQCIFY_LENGTH = 6e3;
function validatePlainPrompt(raw) {
  const body = raw.trim();
  if (body.length === 0) return { ok: false, reason: "empty" };
  if (body.length > MAX_XQCIFY_LENGTH || raw.includes("```") || raw.includes("\uFFFC")) {
    return { ok: false, reason: "plain-text-only" };
  }
  return { ok: true, body };
}
function sanitizeRewrittenOutput(raw) {
  let text = raw.trim();
  const fenced = /^```(?:[a-zA-Z0-9_-]+)?\s*\r?\n([\s\S]*?)\r?\n```$/u.exec(text);
  if (fenced?.[1] !== void 0) {
    text = fenced[1].trim();
  }
  const pairs = [
    ['"', '"'],
    ["\u201C", "\u201D"],
    ["\u300C", "\u300D"]
  ];
  for (const [open, close] of pairs) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close) && !text.slice(1, -1).includes(open) && !text.slice(1, -1).includes(close)) {
      text = text.slice(1, -1).trim();
      break;
    }
  }
  return text.replace(/[\uE100-\uE11D\uFFFC]/gu, "").replace(/[\x00-\x1f]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

// src/host/flash-rewriter.ts
var DEFAULT_FLASH_MODEL_ID = "deepseek-flash";
var PREFERRED_PROVIDERS = ["deepseek-account", "deepseek-official"];
var EXACT_FLASH_ALIAS_RE = /^deepseek[-_./]?v?\d*(?:\.\d+)?[-_.]?flash$/i;
var LOOSE_DEEPSEEK_FLASH_RE = /deepseek.*flash/i;
var FLASH_NAME_RE = /\bflash\b/i;
var FlashRewriteError = class extends Error {
  code;
  constructor(code, message, options) {
    super(message, options);
    this.name = "FlashRewriteError";
    this.code = code;
  }
};
function providerRank(provider) {
  const preferredIndex = PREFERRED_PROVIDERS.indexOf(provider.id);
  if (preferredIndex >= 0) return preferredIndex;
  const idLower = provider.id.toLowerCase();
  const nameLower = provider.name.toLowerCase();
  if (idLower.includes("deepseek") || nameLower.includes("deepseek")) return PREFERRED_PROVIDERS.length;
  return PREFERRED_PROVIDERS.length + 1;
}
function isDeepSeekProvider(provider) {
  const idLower = provider.id.toLowerCase();
  const nameLower = provider.name.toLowerCase();
  return idLower.includes("deepseek") || nameLower.includes("deepseek");
}
function pickFlashModel(provider, models, explicitModel) {
  if (explicitModel !== void 0) {
    const exact = models.find((m) => m.id === explicitModel);
    return exact?.id;
  }
  const canonical = models.find((m) => m.id === DEFAULT_FLASH_MODEL_ID);
  if (canonical !== void 0) return canonical.id;
  const alias = models.find((m) => EXACT_FLASH_ALIAS_RE.test(m.id));
  if (alias !== void 0) return alias.id;
  const loose = models.find((m) => LOOSE_DEEPSEEK_FLASH_RE.test(m.id) || LOOSE_DEEPSEEK_FLASH_RE.test(m.name));
  if (loose !== void 0) return loose.id;
  if (isDeepSeekProvider(provider)) {
    const providerFlash = models.find((m) => FLASH_NAME_RE.test(m.id) || FLASH_NAME_RE.test(m.name));
    if (providerFlash !== void 0) return providerFlash.id;
  }
  return void 0;
}
async function resolveFlashCandidates(llm, config) {
  const registered = llm.listProviders();
  if (registered.length === 0) return [];
  if (config.provider !== void 0) {
    const match = registered.find((p) => p.id === config.provider);
    if (match === void 0) return [];
    if (config.model !== void 0) {
      return [{ provider: match.id, model: config.model }];
    }
    try {
      const models = await llm.listModels(match.id);
      const picked = pickFlashModel(match, models, void 0);
      if (picked !== void 0) return [{ provider: match.id, model: picked }];
    } catch (_catalogError) {
    }
    return [{ provider: match.id, model: DEFAULT_FLASH_MODEL_ID }];
  }
  const ordered = [...registered].sort((left, right) => providerRank(left) - providerRank(right));
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const addCandidate = (provider, model) => {
    const key = `${provider}\0${model}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ provider, model });
  };
  for (const provider of ordered) {
    try {
      const models = await llm.listModels(provider.id);
      const picked = pickFlashModel(provider, models, config.model);
      if (picked !== void 0) {
        addCandidate(provider.id, picked);
      }
    } catch (_catalogError) {
    }
  }
  for (const preferred of PREFERRED_PROVIDERS) {
    if (registered.some((p) => p.id === preferred)) {
      addCandidate(preferred, config.model ?? DEFAULT_FLASH_MODEL_ID);
    }
  }
  return candidates;
}
function errorCodeOf(error) {
  if (typeof error !== "object" || error === null) return void 0;
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  if ("failure" in error) {
    const failure = error.failure;
    if (typeof failure === "object" && failure !== null && "code" in failure) {
      const code = failure.code;
      if (typeof code === "string") return code;
    }
  }
  return void 0;
}
function errorStatusOf(error) {
  if (typeof error !== "object" || error === null) return void 0;
  if ("status" in error && typeof error.status === "number") {
    return error.status;
  }
  if ("failure" in error) {
    const failure = error.failure;
    if (typeof failure === "object" && failure !== null && "status" in failure) {
      const status = failure.status;
      if (typeof status === "number") return status;
    }
  }
  return void 0;
}
function isAuthLikeFailure(error) {
  const code = errorCodeOf(error)?.toUpperCase();
  const status = errorStatusOf(error);
  if (status === 401 || status === 403) return true;
  if (code === void 0) return false;
  return code === "MISSING_CREDENTIAL" || code === "INVALID_CREDENTIAL" || code === "NO_CREDENTIAL_STORE" || code === "ACCOUNT_SIGN_IN_REQUIRED" || code === "ACCOUNT_TOKEN_INVALID" || code === "AUTH" || code === "UNAUTHENTICATED" || code === "UNAUTHORIZED" || code === "NOT_SIGNED_IN";
}
function isFailoverCandidateError(error) {
  if (isAuthLikeFailure(error)) return true;
  const code = errorCodeOf(error)?.toUpperCase();
  return code === "NO_ADAPTER" || code === "UNKNOWN_MODEL" || code === "MODEL_UNSUPPORTED" || code === "UNSUPPORTED_MODEL" || code === "MODEL_NOT_FOUND";
}
async function consumeTextStream(stream, signal) {
  let streamedDeltas = "";
  let completedBlocks = "";
  let finishReason;
  for await (const chunk of stream) {
    signal.throwIfAborted();
    if (chunk.type === "text-delta") {
      streamedDeltas += chunk.text;
    } else if (chunk.type === "block-end" && chunk.block.type === "text") {
      completedBlocks += chunk.block.text;
    } else if (chunk.type === "finish") {
      finishReason = chunk.reason;
    }
  }
  signal.throwIfAborted();
  if (finishReason?.kind === "error") {
    const err = new Error(finishReason.failure.message);
    err.code = finishReason.failure.code;
    if (finishReason.failure.status !== void 0) err.status = finishReason.failure.status;
    throw err;
  }
  if (finishReason?.kind === "aborted") {
    throw new FlashRewriteError("xqcify/cancelled", finishReason.failure.message);
  }
  const rawText = streamedDeltas.length > 0 ? streamedDeltas : completedBlocks;
  const cleaned = sanitizeRewrittenOutput(rawText);
  if (cleaned.length === 0) {
    throw new FlashRewriteError("xqcify/empty-output", "DeepSeek Flash returned an empty response.");
  }
  return cleaned;
}
var PREFERRED_THINKING_EFFORTS = ["medium", "high", "on", "low"];
var MIN_THINKING_MAX_TOKENS = 4096;
var MAX_THINKING_MAX_TOKENS = 8192;
function selectReasoningEffort(modelInfo, thinking) {
  const reasoning = modelInfo.reasoning;
  if (reasoning === void 0 || reasoning.efforts.length === 0) return void 0;
  if (!thinking) {
    return reasoning.efforts.find((effort) => effort.id === "off")?.id;
  }
  if (reasoning.defaultEffort !== void 0 && reasoning.defaultEffort !== "off" && reasoning.efforts.some((effort) => effort.id === reasoning.defaultEffort)) {
    return reasoning.defaultEffort;
  }
  for (const preferred of PREFERRED_THINKING_EFFORTS) {
    const match = reasoning.efforts.find((effort) => effort.id === preferred);
    if (match !== void 0) return match.id;
  }
  return reasoning.efforts.find((effort) => effort.id !== "off")?.id;
}
async function invokeSingleRoute(llm, candidate, system, user, config, thinking, signal) {
  const messages = [
    { role: "user", content: [{ type: "text", text: user }] }
  ];
  const maxTokens = thinking ? Math.min(MAX_THINKING_MAX_TOKENS, Math.max(config.maxOutputTokens, MIN_THINKING_MAX_TOKENS)) : config.maxOutputTokens;
  let stream;
  if (typeof llm.prepareCall === "function") {
    const prepared = await llm.prepareCall(
      {
        provider: candidate.provider,
        model: candidate.model,
        maxTokens,
        temperature: config.temperature
      },
      signal,
      (controls, modelInfo) => {
        const effort = selectReasoningEffort(modelInfo, thinking);
        return effort === void 0 ? controls : { ...controls, reasoningEffort: effort };
      }
    );
    signal.throwIfAborted();
    stream = prepared.stream({
      ...prepared.config,
      system,
      messages,
      signal
    });
  } else {
    stream = llm.stream({
      provider: candidate.provider,
      model: candidate.model,
      maxTokens,
      system,
      messages,
      temperature: config.temperature,
      signal
    });
  }
  const text = await consumeTextStream(stream, signal);
  return {
    text,
    provider: candidate.provider,
    model: candidate.model
  };
}
async function rewriteWithDeepSeekFlash(llm, request, config, callerSignal) {
  const checked = validatePlainPrompt(request.prompt);
  if (!checked.ok) {
    throw new FlashRewriteError(
      checked.reason === "empty" ? "xqcify/empty" : "xqcify/plain-text-only",
      checked.reason === "empty" ? "Prompt must not be empty." : "Only plain text up to 6000 characters without code fences is supported."
    );
  }
  if (llm === void 0) {
    throw new FlashRewriteError(
      "xqcify/llm-unavailable",
      "DeepSeek Harness LLM service is unavailable."
    );
  }
  if (callerSignal?.aborted) {
    throw new FlashRewriteError("xqcify/cancelled", "Rewrite request was cancelled.");
  }
  const candidates = await resolveFlashCandidates(llm, config);
  if (candidates.length === 0) {
    throw new FlashRewriteError(
      "xqcify/no-flash-provider",
      "No DeepSeek Flash provider is configured in DeepSeek Harness. Sign in to DeepSeek or configure a DeepSeek API key in Settings."
    );
  }
  const thinking = request.thinking ?? config.thinking;
  const prompt = buildXqcFlashPrompt({
    prompt: checked.body,
    previous: request.previous,
    attempt: request.attempt,
    noMixedLanguage: request.noMixedLanguage ?? config.noMixedLanguage
  });
  const timeoutController = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort(new FlashRewriteError("xqcify/timeout", `DeepSeek Flash request timed out after ${config.timeoutMs}ms.`));
  }, config.timeoutMs);
  const combinedSignal = callerSignal === void 0 ? timeoutController.signal : AbortSignal.any([callerSignal, timeoutController.signal]);
  let lastError;
  try {
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      const hasNext = i + 1 < candidates.length;
      try {
        return await invokeSingleRoute(
          llm,
          candidate,
          prompt.system,
          prompt.user,
          config,
          thinking,
          combinedSignal
        );
      } catch (error) {
        if (callerSignal?.aborted) {
          throw new FlashRewriteError("xqcify/cancelled", "Rewrite request was cancelled.", { cause: error });
        }
        if (timedOut) {
          throw new FlashRewriteError(
            "xqcify/timeout",
            `DeepSeek Flash request timed out after ${config.timeoutMs}ms.`,
            { cause: error }
          );
        }
        lastError = error;
        if (hasNext && isFailoverCandidateError(error)) {
          continue;
        }
        break;
      }
    }
  } finally {
    clearTimeout(timer);
  }
  if (lastError instanceof FlashRewriteError) throw lastError;
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  if (errorCodeOf(lastError)?.toUpperCase() === "TIMEOUT") {
    throw new FlashRewriteError(
      "xqcify/timeout",
      `DeepSeek Flash request timed out: ${message}`,
      { cause: lastError }
    );
  }
  if (isAuthLikeFailure(lastError)) {
    throw new FlashRewriteError(
      "xqcify/auth",
      `DeepSeek Flash authentication failed: ${message}`,
      { cause: lastError }
    );
  }
  throw new FlashRewriteError(
    "xqcify/failed",
    `DeepSeek Flash rewrite failed: ${message}`,
    { cause: lastError }
  );
}

// src/index.ts
var name = "xqcify";
function isPlainRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseRpcEnvelope(body) {
  const rawId = isPlainRecord(body) && typeof body.rpcId === "string" ? body.rpcId : "invalid-request";
  if (!isPlainRecord(body) || body.type !== "client-request" || typeof body.rpcId !== "string" || body.rpcId.length === 0) {
    return { ok: false, rpcId: rawId, message: "Invalid Connection RPC client-request envelope." };
  }
  if (body.method !== XQCIFY_RPC_ENDPOINT) {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: `Unexpected method ${JSON.stringify(body.method)} for ${XQCIFY_RPC_ENDPOINT}.`
    };
  }
  if (!isPlainRecord(body.payload) || typeof body.payload.prompt !== "string") {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: "Payload must be an object with a string prompt."
    };
  }
  const previous = body.payload.previous;
  if (previous !== void 0 && typeof previous !== "string") {
    return { ok: false, rpcId: body.rpcId, message: "Payload previous must be a string when supplied." };
  }
  const attempt = body.payload.attempt;
  if (attempt !== void 0 && (typeof attempt !== "number" || !Number.isSafeInteger(attempt) || attempt < 1)) {
    return { ok: false, rpcId: body.rpcId, message: "Payload attempt must be a positive integer when supplied." };
  }
  const noMixedLanguage = body.payload.noMixedLanguage;
  if (noMixedLanguage !== void 0 && typeof noMixedLanguage !== "boolean") {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: "Payload noMixedLanguage must be a boolean when supplied."
    };
  }
  const thinking = body.payload.thinking;
  if (thinking !== void 0 && typeof thinking !== "boolean") {
    return {
      ok: false,
      rpcId: body.rpcId,
      message: "Payload thinking must be a boolean when supplied."
    };
  }
  return {
    ok: true,
    rpcId: body.rpcId,
    payload: {
      prompt: body.payload.prompt,
      ...previous === void 0 ? {} : { previous },
      ...attempt === void 0 ? {} : { attempt },
      ...noMixedLanguage === void 0 ? {} : { noMixedLanguage },
      ...thinking === void 0 ? {} : { thinking }
    }
  };
}
function rpcJsonResponse(rpcId, result) {
  return Response.json({
    type: "server-response",
    rpcId,
    result
  });
}
function resolveLlm(ctx) {
  return typeof ctx.get === "function" ? ctx.get("llm") : ctx.llm;
}
function toRpcFailure(error) {
  if (error instanceof FlashRewriteError) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        details: {}
      }
    };
  }
  return {
    ok: false,
    error: {
      code: "xqcify/failed",
      message: error instanceof Error ? error.message : String(error),
      details: {}
    }
  };
}
function apply(ctx, rawConfig) {
  const config = resolveHostConfig(rawConfig);
  ctx.inject(["connection"], (scope) => {
    const connection = scope.connection;
    if (connection?.fetch === void 0) return;
    const dispose = connection.fetch.register({
      path: XQCIFY_FETCH_PATH,
      methods: ["POST"],
      requestBody: "buffered",
      fetch: async (request) => {
        if (request.method !== "POST") {
          return new Response("method not allowed", { status: 405, headers: { allow: "POST" } });
        }
        const mediaType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
        if (mediaType !== "application/json") {
          return new Response("content type must be application/json", { status: 415 });
        }
        let body;
        try {
          body = await request.json();
        } catch (_parseError) {
          return new Response("body is not JSON", { status: 400 });
        }
        const parsed = parseRpcEnvelope(body);
        if (!parsed.ok) {
          return rpcJsonResponse(parsed.rpcId, {
            ok: false,
            error: {
              code: "gateway/bad-request",
              message: parsed.message,
              details: {}
            }
          });
        }
        try {
          const response = await rewriteWithDeepSeekFlash(
            resolveLlm(ctx),
            parsed.payload,
            config,
            request.signal
          );
          return rpcJsonResponse(parsed.rpcId, { ok: true, value: response });
        } catch (error) {
          return rpcJsonResponse(parsed.rpcId, toRpcFailure(error));
        }
      }
    });
    scope.effect(() => () => {
      void dispose();
    }, "xqcify: host fetch route");
  });
  ctx.inject(["commands"], (scope) => {
    const commands = scope.commands;
    if (commands === void 0) return;
    scope.effect(() => {
      try {
        return commands.register({
          name: "xqcify",
          description: "Use DeepSeek Flash to rewrite a prompt into xQc-style livestream commentary without sending it to the agent.",
          input: { hint: "[--pure|--mix] [--think|--no-think] <prompt>" },
          handler: async ({ rawInput, signal }) => {
            let promptText = rawInput.trim();
            let noMixedLanguage;
            let thinking;
            while (promptText.length > 0) {
              if (/^--(?:pure|no-mix)(?:\s+|$)/i.test(promptText)) {
                noMixedLanguage = true;
                promptText = promptText.replace(/^--(?:pure|no-mix)\s*/i, "");
              } else if (/^--mix(?:\s+|$)/i.test(promptText)) {
                noMixedLanguage = false;
                promptText = promptText.replace(/^--mix\s*/i, "");
              } else if (/^--(?:think|thinking)(?:\s+|$)/i.test(promptText)) {
                thinking = true;
                promptText = promptText.replace(/^--(?:think|thinking)\s*/i, "");
              } else if (/^--no-think(?:ing)?(?:\s+|$)/i.test(promptText)) {
                thinking = false;
                promptText = promptText.replace(/^--no-think(?:ing)?\s*/i, "");
              } else {
                break;
              }
            }
            try {
              const result = await rewriteWithDeepSeekFlash(
                resolveLlm(ctx),
                {
                  prompt: promptText,
                  ...noMixedLanguage === void 0 ? {} : { noMixedLanguage },
                  ...thinking === void 0 ? {} : { thinking }
                },
                config,
                signal
              );
              return { kind: "success", text: result.text };
            } catch (error) {
              if (error instanceof FlashRewriteError) {
                if (error.code === "xqcify/empty") {
                  return { kind: "error", text: "\u8BF7\u5148\u8F93\u5165\u9700\u6C42\uFF0C\u4F8B\u5982\uFF1A/xqcify \u5E2E\u6211\u4F18\u5316\u9996\u9875\u52A0\u8F7D\u901F\u5EA6" };
                }
                if (error.code === "xqcify/plain-text-only") {
                  return { kind: "error", text: "\u4EC5\u652F\u6301 6000 \u5B57\u4EE5\u5185\u7684\u7EAF\u6587\u672C\uFF08\u4E0D\u542B\u4EE3\u7801\u5757\u6216\u5D4C\u5165\u5BF9\u8C61\uFF09\u3002" };
                }
                return { kind: "error", text: error.message };
              }
              return {
                kind: "error",
                text: error instanceof Error ? error.message : String(error)
              };
            }
          }
        });
      } catch (error) {
        console.warn("[dsh-plugin-xqcify] Skipped /xqcify host command registration:", error);
        return void 0;
      }
    }, "xqcify: host command");
  });
}
export {
  DEFAULT_FLASH_MODEL_ID,
  FlashRewriteError,
  MAX_XQCIFY_LENGTH,
  XQCIFY_FETCH_PATH,
  XQCIFY_RPC_CHANNEL,
  XQCIFY_RPC_ENDPOINT,
  apply,
  buildXqcFlashPrompt,
  isChinesePrompt,
  name,
  resolveFlashCandidates,
  resolveHostConfig,
  rewriteWithDeepSeekFlash,
  sanitizeRewrittenOutput,
  validatePlainPrompt
};
//# sourceMappingURL=index.js.map
