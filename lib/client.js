window.__ModuleLoader__.load({ id: "dsh-plugin-xqcify", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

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

// src/client/controller.ts
function createValueStore(initial, equal = Object.is) {
  let current = initial;
  const listeners = /* @__PURE__ */ new Set();
  return {
    getSnapshot: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (value) => {
      if (equal(current, value)) return;
      current = value;
      for (const listener of [...listeners]) listener();
    }
  };
}
function sameStringArray(left, right) {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false;
  }
  return true;
}
function flashKeyForErrorCode(code) {
  switch (code) {
    case "xqcify/empty":
      return "flash.empty";
    case "xqcify/plain-text-only":
      return "flash.plainText";
    case "xqcify/no-flash-provider":
    case "xqcify/llm-unavailable":
      return "flash.noFlash";
    case "xqcify/auth":
      return "flash.auth";
    case "xqcify/timeout":
      return "flash.timeout";
    default:
      return "flash.failed";
  }
}
function createXqcifyController(remoteRewrite, options) {
  const memory = /* @__PURE__ */ new Map();
  const triggers = /* @__PURE__ */ new Map();
  const inFlight = /* @__PURE__ */ new Map();
  const cancel = (sessionId) => {
    const active = inFlight.get(sessionId);
    if (active === void 0) return;
    inFlight.delete(sessionId);
    active.abort();
  };
  return {
    async rewrite(sessionId, input, inputActions) {
      if (inFlight.has(sessionId)) {
        return { ok: false, cancelled: true };
      }
      if (input.phase !== "plain" || input.occurrences.length > 0) {
        return { ok: false, flashKey: "flash.plainText" };
      }
      const raw = input.draft;
      const trimmed = raw.trim();
      const memo = memory.get(sessionId);
      const repeat = memo !== void 0 && trimmed.length > 0 && trimmed === memo.previous;
      const candidate = repeat ? memo.original : raw;
      const attempt = repeat ? memo.attempt + 1 : 1;
      const checked = validatePlainPrompt(candidate);
      if (!checked.ok) {
        return {
          ok: false,
          flashKey: checked.reason === "empty" ? "flash.empty" : "flash.plainText"
        };
      }
      const startRev = input.draftRev;
      const startLength = raw.length;
      const controller = new AbortController();
      inFlight.set(sessionId, controller);
      try {
        const noMixedLanguage = options?.getNoMixedLanguage?.() ?? false;
        const thinking = options?.getThinking?.() ?? false;
        const result = await remoteRewrite(
          {
            prompt: checked.body,
            ...repeat ? { previous: memo.previous } : {},
            attempt,
            noMixedLanguage,
            thinking
          },
          controller.signal
        );
        if (controller.signal.aborted) {
          return { ok: false, cancelled: true };
        }
        if (!result.ok) {
          if (result.error.code === "xqcify/cancelled" || result.error.code === "gateway/cancelled") {
            return { ok: false, cancelled: true };
          }
          return {
            ok: false,
            flashKey: flashKeyForErrorCode(result.error.code),
            detail: result.error.message
          };
        }
        const output = result.value.text;
        const applied = inputActions.insertText(output, {
          start: 0,
          end: startLength,
          draftRev: startRev
        });
        if (!applied) {
          return { ok: false, flashKey: "flash.stale" };
        }
        memory.set(sessionId, { original: checked.body, previous: output, attempt });
        inputActions.persistDraft();
        return {
          ok: true,
          output,
          rerolled: repeat,
          provider: result.value.provider,
          model: result.value.model
        };
      } catch (error) {
        if (controller.signal.aborted) {
          return { ok: false, cancelled: true };
        }
        return {
          ok: false,
          flashKey: "flash.failed",
          detail: error instanceof Error ? error.message : String(error)
        };
      } finally {
        if (inFlight.get(sessionId) === controller) {
          inFlight.delete(sessionId);
        }
      }
    },
    cancel,
    isRewritten(sessionId, draft) {
      const memo = memory.get(sessionId);
      if (memo === void 0) return false;
      const trimmed = draft.trim();
      return trimmed.length > 0 && trimmed === memo.previous;
    },
    registerTrigger(sessionId, trigger) {
      triggers.set(sessionId, trigger);
      return () => {
        if (triggers.get(sessionId) === trigger) triggers.delete(sessionId);
        cancel(sessionId);
      };
    },
    resolveTrigger(context) {
      if (context.modal !== null) return void 0;
      const target = context.target;
      const inComposer = target !== null && target.closest?.("[data-composer-card]") !== null;
      if (context.region === "editable" && !inComposer) return void 0;
      const sessionEl = target?.closest?.("[data-conversation-session]");
      const targetedId = sessionEl?.getAttribute("data-conversation-session") ?? void 0;
      if (targetedId !== void 0) {
        const matched = triggers.get(targetedId);
        if (matched !== void 0) return matched;
      }
      if (triggers.size === 1) {
        for (const trigger of triggers.values()) return trigger;
      }
      if (typeof document !== "undefined") {
        const visible = document.querySelectorAll("[data-conversation-session]");
        for (const node of visible) {
          const id = node.getAttribute("data-conversation-session");
          if (id !== null) {
            const matched = triggers.get(id);
            if (matched !== void 0) return matched;
          }
        }
      }
      return void 0;
    },
    dispose() {
      for (const controller of inFlight.values()) controller.abort();
      inFlight.clear();
      memory.clear();
      triggers.clear();
    }
  };
}

// src/client/locales.ts
var LOCALE_NAMESPACE = "xqcify";
var zh = {
  "button.label": "xQcify",
  "button.loading": "\u6539\u5199\u4E2D\u2026",
  "button.aria": "\u7528 DeepSeek Flash \u6269\u5199\u8F93\u5165\u6846\u9700\u6C42",
  "tooltip.rewrite": "\u8C03\u7528 DeepSeek Flash \u6539\u5199\uFF0C\u518D\u70B9\u6362\u4E00\u7248",
  "tooltip.reroll": "\u518D\u70B9\u8C03\u7528 DeepSeek Flash \u6362\u4E00\u7248 \xB7 Ctrl+Z \u53EF\u64A4\u9500",
  "tooltip.loading": "\u6B63\u5728\u8C03\u7528 DeepSeek Flash \u751F\u6210\u2026",
  "tooltip.loadingThinking": "\u6B63\u5728\u8C03\u7528 DeepSeek Flash \u601D\u8003\u5E76\u751F\u6210\u2026",
  "toggle.mixed": "\u4E2D\u82F1",
  "toggle.noMix": "\u4E0D\u6DF7\u642D",
  "toggle.aria": "\u5207\u6362\u662F\u5426\u7981\u6B62\u4E2D\u82F1\u6DF7\u642D",
  "toggle.tooltip.mixed": "\u5F53\u524D\uFF1A\u5141\u8BB8\u4E2D\u82F1\u6DF7\u642D \xB7 \u70B9\u51FB\u5F00\u542F\u300C\u4E0D\u8981\u4E2D\u82F1\u6DF7\u642D\u300D\uFF08\u7EAF\u4E2D\u6587/\u7EAF\u82F1\u6587\uFF09",
  "toggle.tooltip.noMix": "\u5F53\u524D\uFF1A\u4E0D\u8981\u4E2D\u82F1\u6DF7\u642D\uFF08\u7EAF\u4E2D\u6587/\u7EAF\u82F1\u6587\uFF09 \xB7 \u70B9\u51FB\u6062\u590D\u4E2D\u82F1\u6DF7\u642D",
  "thinking.label": "\u601D\u8003",
  "thinking.aria": "\u5207\u6362 DeepSeek Flash \u601D\u8003\u6A21\u5F0F",
  "thinking.tooltip.off": "\u601D\u8003\u6A21\u5F0F\uFF1A\u5173\uFF08\u6781\u901F\u751F\u6210\uFF09 \xB7 \u70B9\u51FB\u5F00\u542F DeepSeek Flash \u601D\u8003\u6A21\u5F0F",
  "thinking.tooltip.on": "\u601D\u8003\u6A21\u5F0F\uFF1A\u5F00\uFF08\u5148\u601D\u8003\u518D\u6539\u5199\uFF09 \xB7 \u70B9\u51FB\u5173\u95ED\u601D\u8003\u6A21\u5F0F",
  "flash.empty": "\u5148\u8F93\u5165\u9700\u6C42",
  "flash.plainText": "\u8BF7\u7528\u7EAF\u6587\u672C",
  "flash.stale": "\u8349\u7A3F\u5DF2\u53D8\u52A8",
  "flash.noFlash": "\u672A\u914D\u7F6E Flash",
  "flash.auth": "Flash \u672A\u767B\u5F55",
  "flash.timeout": "\u8BF7\u6C42\u8D85\u65F6",
  "flash.failed": "\u6539\u5199\u5931\u8D25",
  "shortcut.label": "xQcify \u6269\u5199\u8F93\u5165\u6846\u9700\u6C42 (DeepSeek Flash)"
};
var en = {
  "button.label": "xQcify",
  "button.loading": "Rewriting\u2026",
  "button.aria": "Expand composer prompt with xQcify via DeepSeek Flash",
  "tooltip.rewrite": "Rewrite with DeepSeek Flash, click again for another take",
  "tooltip.reroll": "Click again for a fresh DeepSeek Flash take \xB7 Ctrl+Z to undo",
  "tooltip.loading": "Generating with DeepSeek Flash\u2026",
  "tooltip.loadingThinking": "Thinking and generating with DeepSeek Flash\u2026",
  "toggle.mixed": "Mix",
  "toggle.noMix": "Pure",
  "toggle.aria": "Toggle no-mixed-language mode",
  "toggle.tooltip.mixed": "Bilingual slang ON \xB7 Click to disable Chinese/English mixing",
  "toggle.tooltip.noMix": "No mixed language ON \xB7 Click to allow bilingual slang",
  "thinking.label": "Think",
  "thinking.aria": "Toggle DeepSeek Flash thinking mode",
  "thinking.tooltip.off": "Thinking OFF (fast) \xB7 Click to enable DeepSeek Flash thinking mode",
  "thinking.tooltip.on": "Thinking ON (deeper, slower) \xB7 Click to disable thinking mode",
  "flash.empty": "Type a prompt first",
  "flash.plainText": "Plain text only",
  "flash.stale": "Draft changed",
  "flash.noFlash": "Flash unavailable",
  "flash.auth": "Flash auth required",
  "flash.timeout": "Flash timed out",
  "flash.failed": "Rewrite failed",
  "shortcut.label": "xQcify composer prompt (DeepSeek Flash)"
};

// src/client/XqcifyButton.tsx
var import_react = __toESM(require("react"), 1);
var primitives = __toESM(require("@deepseek-ai/dsh-client-ui-primitives"), 1);
var FLASH_DURATION_MS = 3200;
function LightningIcon() {
  return /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-xqcify-bolt", "aria-hidden": "true" }, /* @__PURE__ */ import_react.default.createElement("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "currentColor" }, /* @__PURE__ */ import_react.default.createElement("path", { d: "M9.6 1.5L3.6 9.3h4.2L6.4 14.5l6-7.8H8.2L9.6 1.5Z" })));
}
function XqcifyButton({
  sessionId,
  useInput,
  useSession,
  inputActions,
  t,
  useShortcutKeys,
  useNoMixedLanguage,
  onToggleNoMixedLanguage,
  useThinking,
  onToggleThinking,
  onRewrite,
  onCancel,
  isRewritten,
  registerTrigger
}) {
  const input = useInput((state) => state);
  const session = useSession?.((state) => state);
  const shortcutKeys = useShortcutKeys((keys) => keys);
  const noMixedLanguage = useNoMixedLanguage?.((value) => value) ?? false;
  const thinking = useThinking?.((value) => value) ?? false;
  const [loading, setLoading] = (0, import_react.useState)(false);
  const [flash, setFlash] = (0, import_react.useState)(null);
  const flashTimer = (0, import_react.useRef)(null);
  const mountedRef = (0, import_react.useRef)(true);
  const requestSeqRef = (0, import_react.useRef)(0);
  const readOnlySubagent = session?.subagent !== void 0 && session.subagent !== null && session.subagent.address.mode !== "continuable";
  const composerBusy = input.phase === "adjudicating" || input.phase === "submitting" || input.phase === "sending";
  const disabled = session?.removed === true || readOnlySubagent || composerBusy || loading;
  const active = !loading && isRewritten(input.draft);
  const clearFlash = (0, import_react.useCallback)(() => {
    if (flashTimer.current !== null) {
      clearTimeout(flashTimer.current);
      flashTimer.current = null;
    }
    setFlash(null);
  }, []);
  const showFlash = (0, import_react.useCallback)((key, detail) => {
    if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    setFlash({ key, ...detail === void 0 ? {} : { detail } });
    flashTimer.current = setTimeout(() => {
      flashTimer.current = null;
      if (mountedRef.current) setFlash(null);
    }, FLASH_DURATION_MS);
  }, []);
  (0, import_react.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (flashTimer.current !== null) {
        clearTimeout(flashTimer.current);
        flashTimer.current = null;
      }
      onCancel();
    };
  }, [onCancel]);
  (0, import_react.useEffect)(() => {
    requestSeqRef.current += 1;
    setLoading(false);
    clearFlash();
  }, [sessionId, clearFlash]);
  const liveRef = (0, import_react.useRef)({ input, inputActions, disabled, onRewrite, showFlash, clearFlash });
  liveRef.current = { input, inputActions, disabled, onRewrite, showFlash, clearFlash };
  const trigger = (0, import_react.useCallback)(() => {
    const current = liveRef.current;
    if (current.disabled) return;
    current.clearFlash();
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setLoading(true);
    void current.onRewrite(current.input, current.inputActions).then((result) => {
      if (!mountedRef.current || requestSeqRef.current !== seq) return;
      setLoading(false);
      if (!result.ok && result.cancelled !== true) {
        current.showFlash(result.flashKey, result.detail);
      }
    });
  }, []);
  (0, import_react.useEffect)(() => registerTrigger(trigger), [registerTrigger, trigger]);
  const label = loading ? t("button.loading") : flash !== null ? t(flash.key) : t("button.label");
  const tooltipLabel = loading ? thinking ? t("tooltip.loadingThinking") : t("tooltip.loading") : flash?.detail !== void 0 && flash.detail.length > 0 ? `${t(flash.key)} \xB7 ${flash.detail}` : active ? t("tooltip.reroll") : t("tooltip.rewrite");
  const Tooltip2 = primitives.Tooltip;
  const tooltipDisabled = session?.removed === true || readOnlySubagent;
  const wrapTooltip = (element, tip, keys) => {
    if (Tooltip2 === void 0) return element;
    return /* @__PURE__ */ import_react.default.createElement(
      Tooltip2,
      {
        label: tip,
        shortcutKeys: keys,
        side: "top",
        delayMs: 400,
        disabled: tooltipDisabled,
        portal: true
      },
      element
    );
  };
  const mainButton = /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-xqcify-btn",
      "aria-label": t("button.aria"),
      "aria-busy": loading || void 0,
      title: Tooltip2 === void 0 ? tooltipLabel : void 0,
      "data-xqcify-button": "",
      "data-loading": loading ? "true" : void 0,
      "data-active": active && flash === null ? "true" : void 0,
      "data-flash": flash !== null && !loading ? "true" : void 0,
      disabled,
      onMouseDown: (event) => {
        event.preventDefault();
      },
      onClick: trigger
    },
    /* @__PURE__ */ import_react.default.createElement(LightningIcon, null),
    /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-xqcify-label" }, label)
  );
  const wrappedMain = wrapTooltip(
    mainButton,
    tooltipLabel,
    !loading && shortcutKeys.length > 0 ? shortcutKeys : void 0
  );
  const hasNoMix = onToggleNoMixedLanguage !== void 0;
  const hasThinking = onToggleThinking !== void 0;
  if (!hasNoMix && !hasThinking) {
    return wrappedMain;
  }
  const noMixTooltip = noMixedLanguage ? t("toggle.tooltip.noMix") : t("toggle.tooltip.mixed");
  const wrappedNoMix = hasNoMix ? wrapTooltip(
    /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-xqcify-toggle",
        "aria-label": t("toggle.aria"),
        "aria-pressed": noMixedLanguage,
        title: Tooltip2 === void 0 ? noMixTooltip : void 0,
        "data-xqcify-no-mix-toggle": "",
        "data-pressed": noMixedLanguage ? "true" : void 0,
        "data-last": hasThinking ? void 0 : "true",
        disabled,
        onMouseDown: (event) => {
          event.preventDefault();
        },
        onClick: onToggleNoMixedLanguage
      },
      noMixedLanguage ? t("toggle.noMix") : t("toggle.mixed")
    ),
    noMixTooltip
  ) : null;
  const thinkingTooltip = thinking ? t("thinking.tooltip.on") : t("thinking.tooltip.off");
  const wrappedThinking = hasThinking ? wrapTooltip(
    /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-xqcify-toggle",
        "aria-label": t("thinking.aria"),
        "aria-pressed": thinking,
        title: Tooltip2 === void 0 ? thinkingTooltip : void 0,
        "data-xqcify-thinking-toggle": "",
        "data-pressed": thinking ? "true" : void 0,
        "data-last": "true",
        disabled,
        onMouseDown: (event) => {
          event.preventDefault();
        },
        onClick: onToggleThinking
      },
      t("thinking.label")
    ),
    thinkingTooltip
  ) : null;
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-xqcify-group", "data-xqcify-group": "" }, wrappedMain, wrappedNoMix, wrappedThinking);
}

// src/client/index.ts
var name = "xqcify";
var inject = ["slots", "locale", "connection"];
var SHORTCUT_ID = "xqcify.rewrite";
var NO_MIX_STORAGE_KEY = "dsh-plugin-xqcify:no-mixed-language";
var THINKING_STORAGE_KEY = "dsh-plugin-xqcify:thinking";
function readStoredFlag(key) {
  try {
    if (typeof window === "undefined" || window.localStorage === void 0) return false;
    return window.localStorage.getItem(key) === "1";
  } catch (_storageError) {
    return false;
  }
}
function writeStoredFlag(key, value) {
  try {
    if (typeof window === "undefined" || window.localStorage === void 0) return;
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch (_storageError) {
  }
}
var PRIMARY_DEFAULTS = {
  "desktop:windows": { code: "KeyX", modifiers: ["primary", "shift"] },
  "desktop:macos": { code: "KeyX", modifiers: ["primary", "shift"] },
  // DSH reserves primary+KeyX on desktop:linux; mirror xQcify's F9 fallback there.
  "desktop:linux": { code: "F9", modifiers: ["primary", "shift"] },
  "web:windows": { code: "KeyX", modifiers: ["primary", "shift"] },
  "web:macos": { code: "KeyX", modifiers: ["primary", "shift"] }
};
var FALLBACK_DEFAULTS = {
  "desktop:windows": { code: "F9", modifiers: ["primary", "shift"] },
  "desktop:macos": { code: "F9", modifiers: ["primary", "shift"] },
  "desktop:linux": { code: "F9", modifiers: ["primary", "shift"] },
  "web:windows": { code: "F9", modifiers: ["primary", "shift"] },
  "web:macos": { code: "F9", modifiers: ["primary", "shift"] }
};
function registerShortcutWithFallback(shortcuts, base) {
  for (const defaults of [PRIMARY_DEFAULTS, FALLBACK_DEFAULTS, {}]) {
    try {
      return shortcuts.register({ ...base, defaults });
    } catch (_error) {
    }
  }
  return () => {
  };
}
function isRewriteResponse(value) {
  return typeof value === "object" && value !== null && typeof value.text === "string" && typeof value.provider === "string" && typeof value.model === "string";
}
function apply(ctx) {
  const slots = ctx.slots;
  const locale = ctx.locale;
  const connection = ctx.connection;
  if (slots === void 0 || locale === void 0 || connection?.rpc === void 0) return;
  ctx.effect(() => locale.register(LOCALE_NAMESPACE, { zh, en }), "xqcify: dictionaries");
  const t = locale.bind(LOCALE_NAMESPACE);
  const remoteRewrite = async (request, signal) => {
    const raw = await connection.rpc.call(XQCIFY_RPC_CHANNEL, XQCIFY_RPC_ENDPOINT, request, signal);
    if (!raw.ok) return raw;
    if (!isRewriteResponse(raw.value)) {
      return {
        ok: false,
        error: {
          code: "xqcify/failed",
          message: "Host returned an unexpected rewrite payload.",
          details: {}
        }
      };
    }
    return { ok: true, value: raw.value };
  };
  const noMixedLanguage = createValueStore(readStoredFlag(NO_MIX_STORAGE_KEY));
  const toggleNoMixedLanguage = () => {
    const next = !noMixedLanguage.getSnapshot();
    noMixedLanguage.set(next);
    writeStoredFlag(NO_MIX_STORAGE_KEY, next);
  };
  const thinking = createValueStore(readStoredFlag(THINKING_STORAGE_KEY));
  const toggleThinking = () => {
    const next = !thinking.getSnapshot();
    thinking.set(next);
    writeStoredFlag(THINKING_STORAGE_KEY, next);
  };
  const controller = createXqcifyController(remoteRewrite, {
    getNoMixedLanguage: () => noMixedLanguage.getSnapshot(),
    getThinking: () => thinking.getSnapshot()
  });
  const shortcutKeys = createValueStore([], sameStringArray);
  ctx.effect(() => () => {
    controller.dispose();
    shortcutKeys.set([]);
  }, "xqcify: controller lifecycle");
  ctx.inject(["shortcuts"], (scope) => {
    const shortcuts = scope.shortcuts;
    if (shortcuts === void 0) return;
    const syncKeys = () => {
      const entry = shortcuts.catalog.getSnapshot().find((row) => row.id === SHORTCUT_ID);
      shortcutKeys.set(entry?.keys ?? []);
    };
    scope.effect(() => registerShortcutWithFallback(shortcuts, {
      id: SHORTCUT_ID,
      label: () => t("shortcut.label"),
      aliases: ["xqcify", "deepseek flash", "rewrite prompt", "xqc", "\u6269\u5199", "\u6539\u5199"],
      regions: ["page", "editable"],
      modals: [],
      resolve: (context) => {
        const trigger = controller.resolveTrigger(context);
        if (trigger === void 0) return { status: "pass" };
        return { status: "handled", run: trigger };
      }
    }), "xqcify: shortcut");
    scope.effect(() => {
      syncKeys();
      const off = shortcuts.catalog.subscribe(syncKeys);
      return () => {
        off();
        shortcutKeys.set([]);
      };
    }, "xqcify: shortcut keys");
  });
  slots.inject("conversation.input.right", () => slots.register({
    name: "conversation.input.right",
    id: "xqcify",
    order: 10,
    locale: LOCALE_NAMESPACE,
    inject: (sessionId) => ({
      hooks: { shortcutKeys, noMixedLanguage, thinking },
      onToggleNoMixedLanguage: toggleNoMixedLanguage,
      onToggleThinking: toggleThinking,
      onRewrite: (input, inputActions) => controller.rewrite(sessionId, input, inputActions),
      onCancel: () => {
        controller.cancel(sessionId);
      },
      isRewritten: (draft) => controller.isRewritten(sessionId, draft),
      registerTrigger: (trigger) => controller.registerTrigger(sessionId, trigger)
    })
  }, XqcifyButton));
}
return module.exports; }, meta: () => ({ stylesheets: { "src/client/xqcify.css": { text: () => ".dsh-xqcify-group{display:inline-flex;align-items:center;gap:1px;vertical-align:middle}.dsh-xqcify-btn,.dsh-xqcify-toggle{display:inline-flex;align-items:center;justify-content:center;height:28px;border:1px solid transparent;background:var(--dsw-specific-selector, rgba(128, 128, 128, .12));color:var(--dsw-alias-label-secondary, inherit);font-family:var(--dsw-font-family, inherit);font-weight:500;white-space:nowrap;cursor:pointer;user-select:none;transition:background-color .12s ease,color .12s ease,border-color .12s ease}.dsh-xqcify-btn{gap:4px;min-width:32px;padding:0 9px;border-radius:var(--dsw-radius-sm, 6px);font-size:13px;line-height:20px}.dsh-xqcify-group .dsh-xqcify-btn{border-radius:var(--dsw-radius-sm, 6px) 0 0 var(--dsw-radius-sm, 6px)}.dsh-xqcify-toggle{padding:0 7px;border-radius:0;font-size:11.5px;line-height:18px}.dsh-xqcify-toggle[data-last=true]{border-radius:0 var(--dsw-radius-sm, 6px) var(--dsw-radius-sm, 6px) 0}@media(hover:hover){.dsh-xqcify-btn:hover:not(:disabled),.dsh-xqcify-toggle:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, .2));color:var(--dsw-alias-label-primary, inherit)}}.dsh-xqcify-btn:active:not(:disabled),.dsh-xqcify-toggle:active:not(:disabled){transform:translateY(.5px)}.dsh-xqcify-btn:focus-visible,.dsh-xqcify-toggle:focus-visible{outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #3b82f6));outline-offset:2px}.dsh-xqcify-btn:disabled,.dsh-xqcify-toggle:disabled{opacity:.45;cursor:default}.dsh-xqcify-toggle[data-pressed=true]{background:#eab30829;border-color:#eab30866;color:#b45309}:root[data-theme=dark] .dsh-xqcify-toggle[data-pressed=true],[data-theme=dark] .dsh-xqcify-toggle[data-pressed=true]{color:#facc15}@media(hover:hover){.dsh-xqcify-toggle[data-pressed=true]:hover:not(:disabled){background:#eab3083d}}.dsh-xqcify-btn[data-loading=true]{opacity:.9;cursor:progress;background:#eab30824;border-color:#eab30859;color:var(--dsw-alias-label-primary, inherit)}.dsh-xqcify-btn[data-active=true]{background:#eab30824;border-color:#eab30852;color:var(--dsw-alias-label-primary, inherit)}@media(hover:hover){.dsh-xqcify-btn[data-active=true]:hover:not(:disabled){background:#eab30838}}.dsh-xqcify-btn[data-flash=true]{background:#eab3082e;border-color:#eab30873;color:#b45309}:root[data-theme=dark] .dsh-xqcify-btn[data-flash=true],[data-theme=dark] .dsh-xqcify-btn[data-flash=true]{color:#facc15}.dsh-xqcify-bolt{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:14px;height:14px;color:#eab308}.dsh-xqcify-btn[data-loading=true] .dsh-xqcify-bolt{animation:dsh-xqcify-pulse .85s ease-in-out infinite}@keyframes dsh-xqcify-pulse{0%,to{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.88)}}@media(prefers-reduced-motion:reduce){.dsh-xqcify-btn[data-loading=true] .dsh-xqcify-bolt{animation:none}}.dsh-xqcify-label{display:inline-block}@container (max-width: 440px){.dsh-xqcify-btn:not([data-flash=true]):not([data-loading=true]){padding:0 7px}.dsh-xqcify-btn:not([data-flash=true]):not([data-loading=true]) .dsh-xqcify-label{display:none}.dsh-xqcify-toggle{padding:0 5px;font-size:11px}}" } } }) });
//# sourceMappingURL=client.js.map
