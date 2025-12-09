'use client'

import { cn } from '@/lib/utils'
import { FOCUS_AREAS, type FocusAreaId } from '@/types'

interface FocusSelectorProps {
  value: FocusAreaId[]
  onChange: (value: FocusAreaId[]) => void
  disabled?: boolean
  maxSelection?: number
}

export function FocusSelector({
  value,
  onChange,
  disabled,
  maxSelection = 3,
}: FocusSelectorProps) {
  const toggleFocus = (id: FocusAreaId) => {
    if (disabled) return

    if (value.includes(id)) {
      // 取消选择
      onChange(value.filter((v) => v !== id))
    } else {
      // 添加选择（最多 maxSelection 个）
      if (value.length < maxSelection) {
        onChange([...value, id])
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {FOCUS_AREAS.map((area) => {
          const isSelected = value.includes(area.id)
          const isDisabled = disabled || (!isSelected && value.length >= maxSelection)

          return (
            <button
              key={area.id}
              type="button"
              onClick={() => toggleFocus(area.id)}
              disabled={isDisabled}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium transition-all',
                'border-2',
                isSelected
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-muted bg-background text-muted-foreground hover:border-muted-foreground/50',
                isDisabled && !isSelected && 'opacity-40 cursor-not-allowed'
              )}
            >
              <span>{area.icon}</span>
              <span>{area.label}</span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {value.length === 0
          ? '不选择则全面分析'
          : `已选 ${value.length}/${maxSelection}`}
      </p>
    </div>
  )
}
