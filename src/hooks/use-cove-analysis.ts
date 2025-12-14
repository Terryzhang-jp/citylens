'use client'

import { useState, useCallback } from 'react'
import type {
  AnalyzeRequest,
  AnalysisResult,
  ReadingStatus,
  CoVeStep,
  CoVeAgentState,
} from '@/types'

export interface CoVeAnalysisState {
  status: ReadingStatus
  originalImage: string | null
  annotatedImage: string | null
  analysis: AnalysisResult | null
  error: string | null
  agentState: CoVeAgentState
  steps: CoVeStep[]
}

const initialAgentState: CoVeAgentState = {
  currentStep: null,
  completedSteps: [],
  thinking: null,
  stepThinking: {},
}

export function useCoVeAnalysis() {
  const [state, setState] = useState<CoVeAnalysisState>({
    status: 'processing',
    originalImage: null,
    annotatedImage: null,
    analysis: null,
    error: null,
    agentState: initialAgentState,
    steps: [],
  })

  const [isLoading, setIsLoading] = useState(false)

  const analyze = useCallback(
    async (
      imageBase64: string,
      location: string,
      _takenAt?: string,
      _userFeeling?: string,
      _focusAreas?: AnalyzeRequest['focusAreas'],
      _customQuestion?: string,
      onStatusChange?: (status: ReadingStatus) => void
    ): Promise<CoVeAnalysisState> => {
      setIsLoading(true)
      setState((prev) => ({
        ...prev,
        status: 'analyzing',
        originalImage: imageBase64,
        error: null,
        agentState: initialAgentState,
        steps: [],
      }))
      onStatusChange?.('analyzing')

      try {
        const response = await fetch('/api/analyze-cove-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64, location }),
        })

        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.error || '分析失败')
        }

        const reader = response.body?.getReader()
        if (!reader) {
          throw new Error('无法读取响应流')
        }

        const decoder = new TextDecoder()
        let buffer = ''
        let finalResult: CoVeAnalysisState | null = null

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          let eventType = ''
          for (const line of lines) {
            if (line.startsWith('event: ')) {
              eventType = line.slice(7)
            } else if (line.startsWith('data: ')) {
              const data = JSON.parse(line.slice(6))

              switch (eventType) {
                case 'init':
                  setState((prev) => ({
                    ...prev,
                    steps: data.steps,
                  }))
                  break

                case 'step_start':
                  setState((prev) => ({
                    ...prev,
                    agentState: {
                      ...prev.agentState,
                      currentStep: data.step,
                      thinking: data.thinking,
                    },
                  }))
                  break

                case 'step_complete':
                  setState((prev) => ({
                    ...prev,
                    agentState: {
                      ...prev.agentState,
                      completedSteps: [...prev.agentState.completedSteps, data.step],
                      stepThinking: {
                        ...prev.agentState.stepThinking,
                        [data.step]: data.thinking,
                      },
                    },
                  }))
                  break

                case 'done':
                  onStatusChange?.('annotating')
                  setState((prev) => ({
                    ...prev,
                    status: 'annotating',
                    analysis: data.data,
                    agentState: {
                      ...prev.agentState,
                      currentStep: null,
                      thinking: null,
                    },
                  }))

                  // 生成标注图
                  try {
                    const annotateRes = await fetch('/api/annotate', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        imageBase64,
                        details: data.data.details,
                      }),
                    })
                    const annotateData = await annotateRes.json()

                    onStatusChange?.('completed')
                    finalResult = {
                      status: 'completed',
                      originalImage: imageBase64,
                      annotatedImage: annotateData.success
                        ? annotateData.annotatedImageBase64
                        : imageBase64,
                      analysis: data.data,
                      error: null,
                      agentState: {
                        currentStep: null,
                        completedSteps: ['perceiver', 'searcher', 'critic', 'synthesizer'],
                        thinking: null,
                        stepThinking: {},
                      },
                      steps: [],
                    }
                    setState(finalResult)
                  } catch {
                    // 标注失败不影响结果
                    onStatusChange?.('completed')
                    finalResult = {
                      status: 'completed',
                      originalImage: imageBase64,
                      annotatedImage: imageBase64,
                      analysis: data.data,
                      error: null,
                      agentState: initialAgentState,
                      steps: [],
                    }
                    setState(finalResult)
                  }
                  break

                case 'error':
                  onStatusChange?.('failed')
                  finalResult = {
                    status: 'failed',
                    originalImage: imageBase64,
                    annotatedImage: null,
                    analysis: null,
                    error: data.error,
                    agentState: initialAgentState,
                    steps: [],
                  }
                  setState(finalResult)
                  break
              }
            }
          }
        }

        setIsLoading(false)
        return (
          finalResult || {
            status: 'failed',
            originalImage: imageBase64,
            annotatedImage: null,
            analysis: null,
            error: '分析未完成',
            agentState: initialAgentState,
            steps: [],
          }
        )
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '分析失败，请重试'
        onStatusChange?.('failed')
        const failedState: CoVeAnalysisState = {
          status: 'failed',
          originalImage: imageBase64,
          annotatedImage: null,
          analysis: null,
          error: errorMessage,
          agentState: initialAgentState,
          steps: [],
        }
        setState(failedState)
        setIsLoading(false)
        return failedState
      }
    },
    []
  )

  return {
    analyze,
    isLoading,
    state,
    agentState: state.agentState,
    steps: state.steps,
  }
}
