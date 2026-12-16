import React from 'react'
import type { DshTooltipProps } from '../../src/types/dsh-ambient.d.ts'

export function Tooltip({ label, shortcutKeys, children }: DshTooltipProps): React.ReactElement {
  return React.createElement(
    'span',
    {
      'data-mock-tooltip': 'true',
      'data-tooltip-label': typeof label === 'function' ? label() : label,
      'data-shortcut-keys': shortcutKeys?.join('+') ?? '',
    },
    children,
  )
}
