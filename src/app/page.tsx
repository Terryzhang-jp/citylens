'use client'

import { useState, useCallback } from 'react'
import { Compass } from 'lucide-react'
import { UploadForm } from '@/components/features/upload-form'
import { LoadingState } from '@/components/features/loading-state'
import { ResultView } from '@/components/features/result-view'
import { useAnalysis, type AnalysisState } from '@/hooks/use-analysis'
import { toast } from 'sonner'
import type { ReadingStatus, FocusAreaId } from '@/types'

type ViewState = 'upload' | 'loading' | 'result'

export default function HomePage() {
  const [viewState, setViewState] = useState<ViewState>('upload')
  const [loadingStatus, setLoadingStatus] = useState<ReadingStatus>('processing')
  const [result, setResult] = useState<AnalysisState | null>(null)
  const [formData, setFormData] = useState<{
    location: string
    userFeeling?: string
  } | null>(null)

  const { analyze, isLoading } = useAnalysis()

  // 处理表单提交
  const handleSubmit = useCallback(
    async (data: {
      imageBase64: string
      location: string
      takenAt?: string
      userFeeling?: string
      focusAreas?: FocusAreaId[]
      customQuestion?: string
    }) => {
      setFormData({
        location: data.location,
        userFeeling: data.userFeeling,
      })
      setViewState('loading')
      setLoadingStatus('processing')

      const analysisResult = await analyze(
        data.imageBase64,
        data.location,
        data.takenAt,
        data.userFeeling,
        data.focusAreas,
        data.customQuestion,
        (status) => setLoadingStatus(status)
      )

      if (analysisResult.status === 'completed' && analysisResult.analysis) {
        setResult(analysisResult)
        setViewState('result')
        toast.success('解读完成！')
      } else {
        toast.error(analysisResult.error || '分析失败，请重试')
        setViewState('upload')
      }
    },
    [analyze]
  )

  // 重置到上传状态
  const handleReset = useCallback(() => {
    setViewState('upload')
    setResult(null)
    setFormData(null)
  }, [])

  return (
    <main className="min-h-dvh bg-background">
      {/* 头部 */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-sm border-b">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-center">
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-primary" />
            <h1 className="text-lg font-semibold">CityLens</h1>
          </div>
        </div>
      </header>

      {/* 主内容区 */}
      <div className="max-w-lg mx-auto px-4 py-6">
        {viewState === 'upload' && (
          <div className="space-y-6">
            {/* 欢迎文案 */}
            <div className="text-center space-y-2 py-4">
              <h2 className="text-2xl font-bold">城市透镜</h2>
              <p className="text-muted-foreground">
                上传一张街景照片，AI 为你解读城市的细节与故事
              </p>
            </div>

            {/* 上传表单 */}
            <UploadForm onSubmit={handleSubmit} isLoading={isLoading} />
          </div>
        )}

        {viewState === 'loading' && (
          <LoadingState status={loadingStatus} />
        )}

        {viewState === 'result' && result?.analysis && (
          <ResultView
            originalImage={result.originalImage!}
            annotatedImage={result.annotatedImage!}
            analysis={result.analysis}
            location={formData?.location || ''}
            userFeeling={formData?.userFeeling}
            onReset={handleReset}
          />
        )}
      </div>

      {/* 底部 */}
      <footer className="border-t mt-auto">
        <div className="max-w-lg mx-auto px-4 py-4 text-center">
          <p className="text-xs text-muted-foreground">
            Powered by Gemini AI
          </p>
        </div>
      </footer>
    </main>
  )
}
