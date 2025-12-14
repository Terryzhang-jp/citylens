'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { ReadingStatus, CoVeStep, CoVeAgentState } from '@/types'

interface LoadingStateProps {
  status: ReadingStatus
  className?: string
  agentState?: CoVeAgentState
  steps?: CoVeStep[]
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

const STEP_ICONS: Record<string, string> = {
  observer: '👁️',
  factChecker: '📚',
  // 旧版兼容
  perceiver: '👁️',
  searcher: '🔍',
  critic: '🧐',
  synthesizer: '📝',
}

export function LoadingState({ status, className, agentState, steps }: LoadingStateProps) {
  const [expanded, setExpanded] = useState(true)
  const config = STATUS_CONFIG[status]

  // 计算进度：如果有 agent 状态，基于步骤计算
  const calculateProgress = () => {
    if (!agentState || !steps || steps.length === 0) {
      return config.progress
    }
    const completedCount = agentState.completedSteps.length
    const currentStepBonus = agentState.currentStep ? 0.5 : 0
    const totalSteps = steps.length
    // 分析阶段占 20-70%，标注阶段占 70-100%
    if (status === 'analyzing') {
      return 20 + ((completedCount + currentStepBonus) / totalSteps) * 50
    }
    return config.progress
  }

  const progress = calculateProgress()
  const hasAgentThinking = agentState && steps && steps.length > 0 && status === 'analyzing'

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
              strokeDashoffset: 276 - (276 * progress) / 100,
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
        {hasAgentThinking && agentState.thinking ? agentState.thinking : config.description}
      </p>

      {/* Agent Thinking 展开区域 */}
      {hasAgentThinking && (
        <div className="w-full max-w-md mt-6">
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mx-auto"
          >
            <span className={cn('transition-transform', expanded && 'rotate-90')}>▶</span>
            <span>Agent is thinking...</span>
          </button>

          {expanded && (
            <div className="mt-4 space-y-3 bg-muted/50 rounded-lg p-4">
              {steps.map((step) => {
                const isCompleted = agentState.completedSteps.includes(step.id)
                const isCurrent = agentState.currentStep === step.id
                const stepResult = agentState.stepThinking[step.id]

                return (
                  <div
                    key={step.id}
                    className={cn(
                      'flex items-start gap-3 p-2 rounded-md transition-colors',
                      isCurrent && 'bg-primary/10',
                      isCompleted && 'opacity-70'
                    )}
                  >
                    {/* 状态图标 */}
                    <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center">
                      {isCompleted ? (
                        <span className="text-green-500">✓</span>
                      ) : isCurrent ? (
                        <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span className="text-muted-foreground/50">○</span>
                      )}
                    </div>

                    {/* 步骤内容 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span>{STEP_ICONS[step.id] || '⚡'}</span>
                        <span className="font-medium text-sm">{step.name}</span>
                        <span className="text-xs text-muted-foreground">- {step.description}</span>
                      </div>
                      {(isCurrent || isCompleted) && (
                        <p className="text-xs text-muted-foreground mt-1 pl-6">
                          {isCurrent ? agentState.thinking : stepResult}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 进度条 */}
      {status !== 'failed' && status !== 'completed' && (
        <div className="w-48 h-1.5 bg-muted rounded-full mt-6 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  )
}
