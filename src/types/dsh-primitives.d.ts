declare module '@deepseek-ai/dsh-client-ui-primitives' {
  import type { ComponentType } from 'react'
  import type { DshTooltipProps } from './dsh-ambient.d.ts'

  export const Tooltip: ComponentType<DshTooltipProps> | undefined
}
