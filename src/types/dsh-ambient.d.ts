import type { ComponentType, ReactElement } from 'react'

export interface ObservableSnapshot<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export type SnapshotSelectorHook<T> = <S>(
  selector: (snapshot: T) => S,
  equal?: (left: S, right: S) => boolean,
) => S

export interface TokenSpan {
  readonly start: number
  readonly end: number
  readonly draftRev: number
}

export interface Occurrence {
  readonly occurrenceId: number
  readonly source: string
  readonly ref: string
  readonly offset: number
  readonly length: number
  readonly label: string
  readonly clipboardText: string
}

export interface InputState {
  readonly draft: string
  readonly attachmentIds: readonly string[]
  readonly draftRev: number
  readonly phase: 'plain' | 'adjudicating' | 'claimed' | 'submitting' | 'sending'
  readonly occurrences: readonly Occurrence[]
  readonly queue: readonly unknown[]
}

export interface InputActions {
  captureInsertion(): TokenSpan
  insertText(text: string, span: TokenSpan): boolean
  setDraft(text: string): void
  persistDraft(): void
  submit(): void
}

export interface SessionSnapshot {
  readonly sessionId?: string
  readonly removed?: boolean
  readonly running?: boolean
  readonly subagent?: { readonly address: { readonly mode?: string } } | null
}

export type ShortcutModifier = 'primary' | 'control' | 'alt' | 'shift' | 'meta'
export type ShortcutProfile =
  | 'desktop:macos'
  | 'desktop:windows'
  | 'desktop:linux'
  | 'web:macos'
  | 'web:windows'
  | 'web:linux'

export interface ShortcutBinding {
  readonly code: string
  readonly secondCode?: string
  readonly modifiers: readonly ShortcutModifier[]
}

export interface ShortcutContext {
  readonly source?: 'keyboard' | 'menu' | 'iframe' | 'webview'
  readonly region: 'page' | 'editable' | 'terminal'
  readonly modal: string | null
  readonly target: Element | null
}

export type ShortcutResolution =
  | { readonly status: 'handled'; run(): void }
  | { readonly status: 'blocked'; readonly reason: string }
  | { readonly status: 'pass' }

export interface ShortcutCommand {
  readonly id: string
  readonly label: () => string
  readonly aliases: readonly string[]
  readonly defaults: Readonly<Partial<Record<ShortcutProfile, ShortcutBinding>>>
  readonly regions: readonly ('page' | 'editable' | 'terminal')[]
  readonly modals: readonly string[]
  resolve(context: ShortcutContext): ShortcutResolution
}

export interface ShortcutCatalogEntry {
  readonly id: string
  readonly label: string
  readonly keys: readonly string[]
}

export interface DshShortcutsService {
  readonly catalog: ObservableSnapshot<readonly ShortcutCatalogEntry[]>
  register(command: ShortcutCommand): () => void
}

export interface DshLocaleService {
  register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void
  bind(namespace: string): (key: string) => string
}

export interface DshSlotRegistrationOptions<Props = Record<string, unknown>> {
  readonly name: string
  readonly id?: string
  readonly order?: number
  readonly label?: string | (() => string)
  readonly locale?: string
  readonly inject?: (sessionId: string) => Record<string, unknown>
}

export interface DshSlotsService {
  inject(slotName: string, factory: () => (() => void) | Iterable<() => void>): () => void
  register<Props>(
    options: DshSlotRegistrationOptions<Props>,
    component: ComponentType<Props>,
  ): () => void
}

export interface ConnectionRpcFailure {
  readonly code: string
  readonly message: string
  readonly details: object
}

export type ConnectionRpcResult<T = unknown> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ConnectionRpcFailure }

export interface ClientConnectionRpc {
  call(
    channel: string,
    endpoint: string,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<ConnectionRpcResult<unknown>>
}

export interface DshClientConnectionService {
  readonly rpc: ClientConnectionRpc
}

export interface ConnectionFetchRoute {
  readonly path: string
  readonly methods: readonly ('GET' | 'HEAD' | 'POST')[]
  readonly requestBody: 'buffered' | 'streaming'
  readonly fetch: (request: Request) => Promise<Response>
}

export interface DshHostConnectionService {
  readonly fetch: {
    register(route: ConnectionFetchRoute): () => Promise<void> | void
  }
}

export interface DshLlmProviderInfo {
  readonly id: string
  readonly name: string
}

export interface DshLlmModelInfo {
  readonly provider: string
  readonly id: string
  readonly name: string
  readonly description?: string
}

export interface DshLlmResolvedModelInfo extends DshLlmModelInfo {
  readonly reasoning?: {
    readonly efforts: readonly { readonly id: string; readonly name: string }[]
    readonly defaultEffort?: string
  }
}

export interface DshLlmCallConfig {
  readonly provider: string
  readonly model: string
  readonly maxTokens?: number
  readonly temperature?: number
  readonly reasoningEffort?: string
}

export interface DshLlmGenerateOptions extends DshLlmCallConfig {
  readonly system?: string
  readonly messages: readonly {
    readonly role: 'user'
    readonly content: readonly { readonly type: 'text'; readonly text: string }[]
  }[]
  readonly signal?: AbortSignal
}

export type DshLlmStreamChunk =
  | { readonly type: 'text-delta'; readonly index: number; readonly text: string }
  | { readonly type: 'reasoning-delta'; readonly index: number; readonly text: string }
  | { readonly type: 'block-start'; readonly index: number; readonly blockType: string }
  | {
      readonly type: 'block-end'
      readonly index: number
      readonly block:
        | { readonly type: 'text'; readonly text: string }
        | { readonly type: 'reasoning' | 'tool-call' | 'other' }
    }
  | {
      readonly type: 'finish'
      readonly reason:
        | { readonly kind: 'stop' }
        | { readonly kind: 'max-tokens' }
        | { readonly kind: 'tool-calls' }
        | { readonly kind: 'aborted'; readonly failure: { readonly message: string; readonly code: string; readonly status?: number } }
        | { readonly kind: 'error'; readonly failure: { readonly message: string; readonly code: string; readonly status?: number } }
    }
  | { readonly type: 'tool-call-delta' | 'usage' | 'response-meta' }

export interface DshPreparedLlmCall {
  readonly config: DshLlmCallConfig
  stream(options: DshLlmGenerateOptions): AsyncIterable<DshLlmStreamChunk>
}

export interface DshLlmRuntime {
  listProviders(): DshLlmProviderInfo[]
  listModels(provider: string): Promise<DshLlmModelInfo[]>
  prepareCall?(
    config: DshLlmCallConfig,
    signal?: AbortSignal,
    configure?: (
      controls: DshLlmCallConfig,
      model: DshLlmResolvedModelInfo,
    ) => DshLlmCallConfig,
  ): Promise<DshPreparedLlmCall>
  stream(options: DshLlmGenerateOptions): AsyncIterable<DshLlmStreamChunk>
}

export interface DshCommandInvocation {
  readonly rawInput: string
  readonly signal?: AbortSignal
}

export type DshCommandResult =
  | { readonly kind: 'success'; readonly text?: string }
  | { readonly kind: 'error'; readonly text: string }

export interface DshCommandDefinition {
  readonly name: string
  readonly description: string
  readonly input?: { readonly hint: string; readonly attachments?: boolean }
  readonly handler: (invocation: DshCommandInvocation) => DshCommandResult | Promise<DshCommandResult>
}

export interface DshCommandsService {
  register(definition: DshCommandDefinition): () => void
}

export interface DshContext {
  readonly slots?: DshSlotsService
  readonly locale?: DshLocaleService
  readonly shortcuts?: DshShortcutsService
  readonly commands?: DshCommandsService
  readonly connection?: DshClientConnectionService & DshHostConnectionService
  readonly llm?: DshLlmRuntime
  get?<K extends keyof DshContext>(name: K): DshContext[K]
  effect(callback: () => void | (() => void | Promise<void>), label?: string): () => void
  inject(deps: readonly string[], callback: (scope: DshContext) => void): () => void
}

export interface DshTooltipProps {
  readonly label: string | (() => string)
  readonly shortcutKeys?: readonly string[]
  readonly side?: 'top' | 'bottom' | 'left' | 'right'
  readonly align?: 'center' | 'end'
  readonly delayMs?: number
  readonly disabled?: boolean
  readonly portal?: boolean
  readonly children: ReactElement
}
