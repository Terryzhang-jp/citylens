'use client'

import { cn } from '@/lib/utils'
import type { ReadingStatus } from '@/types'

interface LoadingStateProps {
  status: ReadingStatus
  className?: string
}

const STATUS_CONFIG = {
  processing: {
    title: '准备中',
    description: '正在准备分析...',
    progress: 10,
  },
  analyzing: {
    title: '解读中',
    description: 'AI 正在分析街景细节...',
    progress: 40,
  },
  annotating: {
    title: '标注中',
    description: '正在生成标注图...',
    progress: 75,
  },
  completed: {
    title: '完成',
    description: '解读完成！',
    progress: 100,
  },
  failed: {
    title: '失败',
    description: '处理失败，请重试',
    progress: 0,
  },
}

export function LoadingState({ status, className }: LoadingStateProps) {
  const config = STATUS_CONFIG[status]

  return (
    <div className={cn('flex flex-col items-center justify-center py-12', className)}>
      {/* 动画图标 */}
      <div className="relative w-24 h-24 mb-6">
        {/* 外圈 */}
        <div
          className={cn(
            'absolute inset-0 rounded-full border-4 border-muted',
            status === 'failed' && 'border-destructive/30'
          )}
        />
        {/* 进度圈 */}
        <svg className="absolute inset-0 w-24 h-24 -rotate-90">
          <circle
            cx="48"
            cy="48"
            r="44"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            className={cn(
              'text-primary transition-all duration-500',
              status === 'failed' && 'text-destructive'
            )}
            style={{
              strokeDasharray: 276,
              strokeDashoffset: 276 - (276 * config.progress) / 100,
            }}
          />
        </svg>
        {/* 中心图标 */}
        <div className="absolute inset-0 flex items-center justify-center">
          {status === 'failed' ? (
            <span className="text-2xl">!</span>
          ) : status === 'completed' ? (
            <span className="text-2xl">✓</span>
          ) : (
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          )}
        </div>
      </div>

      {/* 状态文字 */}
      <h3 className="text-lg font-medium mb-2">{config.title}</h3>
      <p className="text-sm text-muted-foreground text-center max-w-xs">
        {config.description}
      </p>

      {/* 进度条 */}
      {status !== 'failed' && status !== 'completed' && (
        <div className="w-48 h-1.5 bg-muted rounded-full mt-6 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${config.progress}%` }}
          />
        </div>
      )}
    </div>
  )
}
