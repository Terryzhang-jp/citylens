'use client'

import { useState, useCallback } from 'react'
import { Compass } from 'lucide-react'
import { UploadForm } from '@/components/features/upload-form'
import { LoadingState } from '@/components/features/loading-state'
import { ResultView } from '@/components/features/result-view'
import { UserMenu } from '@/components/features/user-menu'
import { useAnalysis, type AnalysisState } from '@/hooks/use-analysis'
import { useAuth } from '@/contexts/auth-context'
import { uploadImage, createReading } from '@/services/readings'
import { forwardGeocode } from '@/lib/geocoding'
import { toast } from 'sonner'
import type { ReadingStatus, FocusAreaId } from '@/types'

type ViewState = 'upload' | 'loading' | 'result'

interface FormData {
  imageBase64: string
  location: string
  latitude?: number
  longitude?: number
  takenAt?: string
  userFeeling?: string
  focusAreas?: FocusAreaId[]
  customQuestion?: string
}

export default function HomePage() {
  const [viewState, setViewState] = useState<ViewState>('upload')
  const [loadingStatus, setLoadingStatus] = useState<ReadingStatus>('processing')
  const [result, setResult] = useState<AnalysisState | null>(null)
  const [formData, setFormData] = useState<FormData | null>(null)

  const { analyze, isLoading } = useAnalysis()
  const { user } = useAuth()

  // 保存分析记录到数据库
  const saveReading = useCallback(
    async (data: FormData, analysisResult: AnalysisState) => {
      if (!user || !analysisResult.analysis) return

      try {
        // 上传原图到 Storage
        const imageUrl = await uploadImage(user.id, data.imageBase64)

        // 上传标注图到 Storage（如果有）
        let annotatedImageUrl: string | null = null
        if (
          analysisResult.annotatedImage &&
          analysisResult.annotatedImage !== analysisResult.originalImage
        ) {
          annotatedImageUrl = await uploadImage(user.id, analysisResult.annotatedImage)
        }

        // 如果没有坐标，尝试通过地点文本进行正向地理编码
        let finalLatitude = data.latitude
        let finalLongitude = data.longitude
        if (!finalLatitude || !finalLongitude) {
          try {
            const geocodeResult = await forwardGeocode(data.location)
            if (geocodeResult) {
              finalLatitude = geocodeResult.latitude
              finalLongitude = geocodeResult.longitude
            }
          } catch (error) {
            console.error('Forward geocoding failed:', error)
            // 继续保存，即使没有坐标
          }
        }

        // 创建分析记录
        await createReading(user.id, {
          image_url: imageUrl,
          annotated_image_url: annotatedImageUrl,
          location_text: data.location,
          latitude: finalLatitude,
          longitude: finalLongitude,
          taken_at: data.takenAt,
          user_feeling: data.userFeeling,
          focus_areas: data.focusAreas,
          custom_question: data.customQuestion,
          analysis: analysisResult.analysis,
        })

        toast.success('已保存到历史记录')
      } catch (error) {
        console.error('Failed to save reading:', error)
        // 保存失败不影响用户体验，静默失败
      }
    },
    [user]
  )

  // 处理表单提交
  const handleSubmit = useCallback(
    async (data: FormData) => {
      setFormData(data)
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

        // 如果用户已登录，自动保存记录
        if (user) {
          saveReading(data, analysisResult)
        }
      } else {
        toast.error(analysisResult.error || '分析失败，请重试')
        setViewState('upload')
      }
    },
    [analyze, user, saveReading]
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
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-primary" />
            <h1 className="text-lg font-semibold">CityLens</h1>
          </div>
          <UserMenu />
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
