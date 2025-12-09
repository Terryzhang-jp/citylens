'use client'

import { useMutation } from '@tanstack/react-query'
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  AnnotateRequest,
  AnnotateResponse,
  AnalysisResult,
  ReadingStatus,
} from '@/types'

// 分析街景图片
async function analyzeImage(data: AnalyzeRequest): Promise<AnalyzeResponse> {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || '分析失败')
  }

  return response.json()
}

// 生成标注图
async function annotateImage(data: AnnotateRequest): Promise<AnnotateResponse> {
  const response = await fetch('/api/annotate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || '标注失败')
  }

  return response.json()
}

export interface AnalysisState {
  status: ReadingStatus
  originalImage: string | null
  annotatedImage: string | null
  analysis: AnalysisResult | null
  error: string | null
}

export function useAnalysis() {
  // 分析 mutation
  const analyzeMutation = useMutation({
    mutationFn: analyzeImage,
  })

  // 标注 mutation
  const annotateMutation = useMutation({
    mutationFn: annotateImage,
  })

  // 执行完整的分析流程
  const analyze = async (
    imageBase64: string,
    location: string,
    takenAt?: string,
    userFeeling?: string,
    focusAreas?: AnalyzeRequest['focusAreas'],
    customQuestion?: string,
    onStatusChange?: (status: ReadingStatus) => void
  ): Promise<AnalysisState> => {
    try {
      // 阶段1: 分析图片
      onStatusChange?.('analyzing')
      const analyzeResult = await analyzeMutation.mutateAsync({
        imageBase64,
        location,
        takenAt,
        userFeeling,
        focusAreas,
        customQuestion,
      })

      if (!analyzeResult.success || !analyzeResult.data) {
        throw new Error(analyzeResult.error || '分析失败')
      }

      // 阶段2: 生成标注图
      onStatusChange?.('annotating')
      const annotateResult = await annotateMutation.mutateAsync({
        imageBase64,
        details: analyzeResult.data.details,
      })

      // 标注可能失败，但不影响结果展示
      const annotatedImage = annotateResult.success
        ? annotateResult.annotatedImageBase64
        : imageBase64

      onStatusChange?.('completed')

      return {
        status: 'completed',
        originalImage: imageBase64,
        annotatedImage: annotatedImage || imageBase64,
        analysis: analyzeResult.data,
        error: null,
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : '分析失败，请重试'

      onStatusChange?.('failed')

      return {
        status: 'failed',
        originalImage: imageBase64,
        annotatedImage: null,
        analysis: null,
        error: errorMessage,
      }
    }
  }

  return {
    analyze,
    isAnalyzing: analyzeMutation.isPending,
    isAnnotating: annotateMutation.isPending,
    isLoading: analyzeMutation.isPending || annotateMutation.isPending,
  }
}
