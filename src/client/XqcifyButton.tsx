import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives'
import type {
  InputActions,
  InputState,
  SessionSnapshot,
  SnapshotSelectorHook,
} from '../types/dsh-ambient.d.ts'
import type { RewriteAttemptOutcome, XqcifyFlashKey } from './controller.ts'
import type { XqcifyLocaleKey } from './locales.ts'

export interface XqcifyButtonProps {
  readonly sessionId: string
  readonly useInput: SnapshotSelectorHook<InputState>
  readonly useSession?: SnapshotSelectorHook<SessionSnapshot | undefined>
  readonly inputActions: InputActions
  readonly t: (key: XqcifyLocaleKey) => string
  readonly useShortcutKeys: SnapshotSelectorHook<readonly string[]>
  readonly useNoMixedLanguage?: SnapshotSelectorHook<boolean>
  readonly onToggleNoMixedLanguage?: () => void
  readonly useThinking?: SnapshotSelectorHook<boolean>
  readonly onToggleThinking?: () => void
  readonly onRewrite: (input: InputState, inputActions: InputActions) => Promise<RewriteAttemptOutcome>
  readonly onCancel: () => void
  readonly isRewritten: (draft: string) => boolean
  readonly registerTrigger: (trigger: () => void) => () => void
}

const FLASH_DURATION_MS = 3200

interface FlashState {
  readonly key: XqcifyFlashKey
  readonly detail?: string
}

function LightningIcon(): React.ReactElement {
  return (
    <span className="dsh-xqcify-bolt" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor">
        <path d="M9.6 1.5L3.6 9.3h4.2L6.4 14.5l6-7.8H8.2L9.6 1.5Z" />
      </svg>
    </span>
  )
}

export function XqcifyButton({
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
  registerTrigger,
}: XqcifyButtonProps): React.ReactElement {
  const input = useInput(state => state)
  const session = useSession?.(state => state)
  const shortcutKeys = useShortcutKeys(keys => keys)
  const noMixedLanguage = useNoMixedLanguage?.(value => value) ?? false
  const thinking = useThinking?.(value => value) ?? false
  const [loading, setLoading] = useState(false)
  const [flash, setFlash] = useState<FlashState | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const requestSeqRef = useRef(0)

  const readOnlySubagent =
    session?.subagent !== undefined &&
    session.subagent !== null &&
    session.subagent.address.mode !== 'continuable'
  const composerBusy =
    input.phase === 'adjudicating' || input.phase === 'submitting' || input.phase === 'sending'
  const disabled = session?.removed === true || readOnlySubagent || composerBusy || loading
  const active = !loading && isRewritten(input.draft)

  const clearFlash = useCallback(() => {
    if (flashTimer.current !== null) {
      clearTimeout(flashTimer.current)
      flashTimer.current = null
    }
    setFlash(null)
  }, [])

  const showFlash = useCallback((key: XqcifyFlashKey, detail?: string) => {
    if (flashTimer.current !== null) clearTimeout(flashTimer.current)
    setFlash({ key, ...(detail === undefined ? {} : { detail }) })
    flashTimer.current = setTimeout(() => {
      flashTimer.current = null
      if (mountedRef.current) setFlash(null)
    }, FLASH_DURATION_MS)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (flashTimer.current !== null) {
        clearTimeout(flashTimer.current)
        flashTimer.current = null
      }
      onCancel()
    }
  }, [onCancel])

  useEffect(() => {
    requestSeqRef.current += 1
    setLoading(false)
    clearFlash()
  }, [sessionId, clearFlash])

  const liveRef = useRef({ input, inputActions, disabled, onRewrite, showFlash, clearFlash })
  liveRef.current = { input, inputActions, disabled, onRewrite, showFlash, clearFlash }

  const trigger = useCallback(() => {
    const current = liveRef.current
    if (current.disabled) return
    current.clearFlash()
    const seq = requestSeqRef.current + 1
    requestSeqRef.current = seq
    setLoading(true)
    void current.onRewrite(current.input, current.inputActions).then((result) => {
      if (!mountedRef.current || requestSeqRef.current !== seq) return
      setLoading(false)
      if (!result.ok && result.cancelled !== true) {
        current.showFlash(result.flashKey, result.detail)
      }
    })
  }, [])

  useEffect(() => registerTrigger(trigger), [registerTrigger, trigger])

  const label = loading
    ? t('button.loading')
    : flash !== null
      ? t(flash.key)
      : t('button.label')

  const tooltipLabel = loading
    ? (thinking ? t('tooltip.loadingThinking') : t('tooltip.loading'))
    : flash?.detail !== undefined && flash.detail.length > 0
      ? `${t(flash.key)} · ${flash.detail}`
      : active
        ? t('tooltip.reroll')
        : t('tooltip.rewrite')

  const Tooltip = primitives.Tooltip
  const tooltipDisabled = session?.removed === true || readOnlySubagent

  const wrapTooltip = (
    element: React.ReactElement,
    tip: string,
    keys?: readonly string[],
  ): React.ReactElement => {
    if (Tooltip === undefined) return element
    return (
      <Tooltip
        label={tip}
        shortcutKeys={keys}
        side="top"
        delayMs={400}
        disabled={tooltipDisabled}
        portal
      >
        {element}
      </Tooltip>
    )
  }

  const mainButton = (
    <button
      type="button"
      className="dsh-xqcify-btn"
      aria-label={t('button.aria')}
      aria-busy={loading || undefined}
      title={Tooltip === undefined ? tooltipLabel : undefined}
      data-xqcify-button=""
      data-loading={loading ? 'true' : undefined}
      data-active={active && flash === null ? 'true' : undefined}
      data-flash={flash !== null && !loading ? 'true' : undefined}
      disabled={disabled}
      onMouseDown={(event) => {
        // Keep focus inside Lexical so Ctrl+Z and immediate typing continue seamlessly.
        event.preventDefault()
      }}
      onClick={trigger}
    >
      <LightningIcon />
      <span className="dsh-xqcify-label">{label}</span>
    </button>
  )

  const wrappedMain = wrapTooltip(
    mainButton,
    tooltipLabel,
    !loading && shortcutKeys.length > 0 ? shortcutKeys : undefined,
  )

  const hasNoMix = onToggleNoMixedLanguage !== undefined
  const hasThinking = onToggleThinking !== undefined
  if (!hasNoMix && !hasThinking) {
    return wrappedMain
  }

  const noMixTooltip = noMixedLanguage ? t('toggle.tooltip.noMix') : t('toggle.tooltip.mixed')
  const wrappedNoMix = hasNoMix
    ? wrapTooltip(
        <button
          type="button"
          className="dsh-xqcify-toggle"
          aria-label={t('toggle.aria')}
          aria-pressed={noMixedLanguage}
          title={Tooltip === undefined ? noMixTooltip : undefined}
          data-xqcify-no-mix-toggle=""
          data-pressed={noMixedLanguage ? 'true' : undefined}
          data-last={hasThinking ? undefined : 'true'}
          disabled={disabled}
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          onClick={onToggleNoMixedLanguage}
        >
          {noMixedLanguage ? t('toggle.noMix') : t('toggle.mixed')}
        </button>,
        noMixTooltip,
      )
    : null

  const thinkingTooltip = thinking ? t('thinking.tooltip.on') : t('thinking.tooltip.off')
  const wrappedThinking = hasThinking
    ? wrapTooltip(
        <button
          type="button"
          className="dsh-xqcify-toggle"
          aria-label={t('thinking.aria')}
          aria-pressed={thinking}
          title={Tooltip === undefined ? thinkingTooltip : undefined}
          data-xqcify-thinking-toggle=""
          data-pressed={thinking ? 'true' : undefined}
          data-last="true"
          disabled={disabled}
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          onClick={onToggleThinking}
        >
          {t('thinking.label')}
        </button>,
        thinkingTooltip,
      )
    : null

  return (
    <div className="dsh-xqcify-group" data-xqcify-group="">
      {wrappedMain}
      {wrappedNoMix}
      {wrappedThinking}
    </div>
  )
}
