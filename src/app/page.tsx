'use client'

import { useState, useCallback } from 'react'
import { Compass, Sparkles, Save, X, ArrowLeft } from 'lucide-react'
import { CameraView, type CapturedImage } from '@/components/features/camera-view'
import { QuickSaveModal } from '@/components/features/quick-save-modal'
import { UploadForm } from '@/components/features/upload-form'
import { LoadingState } from '@/components/features/loading-state'
import { ResultView } from '@/components/features/result-view'
import { UserMenu } from '@/components/features/user-menu'
import { Button } from '@/components/ui/button'
import { useCoVeAnalysis, type CoVeAnalysisState } from '@/hooks/use-cove-analysis'
import { useAuth } from '@/contexts/auth-context'
import { uploadImage, createReading, createQuickReading, updateReadingTags } from '@/services/readings'
import { forwardGeocode } from '@/lib/geocoding'
import { toast } from 'sonner'
import type { ReadingStatus, FocusAreaId } from '@/types'

// 后台 AI 打标（不阻塞 UI）
async function generateTagsInBackground(readingId: string, imageUrl: string) {
  try {
    const response = await fetch('/api/tag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageUrl }),
    })

    if (!response.ok) return

    const data = await response.json()
    if (data.success && data.tags?.length > 0) {
      await updateReadingTags(readingId, data.tags)
    }
  } catch (error) {
    console.error('Background tagging failed:', error)
  }
}

type ViewState = 'camera' | 'preview' | 'analyze-form' | 'loading' | 'result'

interface CapturedData {
  imageBase64: string
  takenAt?: string
  latitude?: number
  longitude?: number
}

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
  const [viewState, setViewState] = useState<ViewState>('camera')
  const [capturedData, setCapturedData] = useState<CapturedData | null>(null)
  const [loadingStatus, setLoadingStatus] = useState<ReadingStatus>('processing')
  const [result, setResult] = useState<CoVeAnalysisState | null>(null)
  const [formData, setFormData] = useState<FormData | null>(null)
  const [showQuickSaveModal, setShowQuickSaveModal] = useState(false)

  const { analyze, isLoading, agentState, steps } = useCoVeAnalysis()
  const { user } = useAuth()

  // 处理相机拍照/选择
  const handleCapture = useCallback((image: CapturedImage) => {
    setCapturedData({
      imageBase64: image.base64,
      takenAt: image.takenAt,
      latitude: image.latitude,
      longitude: image.longitude,
    })
    setViewState('preview')
  }, [])

  // 快速保存
  const handleQuickSave = useCallback(
    async (data: {
      locationText: string
      latitude?: number
      longitude?: number
      takenAt?: string
      userFeeling?: string
    }) => {
      if (!user || !capturedData) {
        toast.error('请先登录')
        return
      }

      try {
        // 如果没有坐标，尝试正向地理编码
        let finalLatitude = data.latitude
        let finalLongitude = data.longitude
        if (!finalLatitude || !finalLongitude) {
          try {
            const geocodeResult = await forwardGeocode(data.locationText)
            if (geocodeResult) {
              finalLatitude = geocodeResult.latitude
              finalLongitude = geocodeResult.longitude
            }
          } catch {
            // 忽略地理编码错误
          }
        }

        const reading = await createQuickReading(user.id, {
          imageBase64: capturedData.imageBase64,
          locationText: data.locationText,
          latitude: finalLatitude,
          longitude: finalLongitude,
          takenAt: data.takenAt,
          userFeeling: data.userFeeling,
        })

        // 后台 AI 打标（不阻塞 UI）
        generateTagsInBackground(reading.id, reading.image_url)

        toast.success('已保存')
        setViewState('camera')
        setCapturedData(null)
      } catch (error) {
        console.error('Quick save failed:', error)
        toast.error('保存失败，请重试')
        throw error
      }
    },
    [user, capturedData]
  )

  // 进入 AI 分析流程
  const handleStartAnalyze = useCallback(() => {
    setViewState('analyze-form')
  }, [])

  // 保存分析记录到数据库
  const saveAnalyzedReading = useCallback(
    async (data: FormData, analysisResult: CoVeAnalysisState) => {
      if (!user || !analysisResult.analysis) return

      try {
        const imageUrl = await uploadImage(user.id, data.imageBase64)

        let annotatedImageUrl: string | null = null
        if (
          analysisResult.annotatedImage &&
          analysisResult.annotatedImage !== analysisResult.originalImage
        ) {
          annotatedImageUrl = await uploadImage(user.id, analysisResult.annotatedImage)
        }

        let finalLatitude = data.latitude
        let finalLongitude = data.longitude
        if (!finalLatitude || !finalLongitude) {
          try {
            const geocodeResult = await forwardGeocode(data.location)
            if (geocodeResult) {
              finalLatitude = geocodeResult.latitude
              finalLongitude = geocodeResult.longitude
            }
          } catch {
            // 忽略
          }
        }

        const reading = await createReading(user.id, {
          image_url: imageUrl,
          annotated_image_url: annotatedImageUrl,
          location_text: data.location,
          latitude: finalLatitude,
          longitude: finalLongitude,
          taken_at: data.takenAt,
          user_feeling: data.userFeeling,
          focus_areas: data.focusAreas,
          custom_question: data.customQuestion,
          reading_type: 'analyzed',
          analysis: analysisResult.analysis,
        })

        // 后台 AI 打标（不阻塞 UI）
        generateTagsInBackground(reading.id, imageUrl)

        toast.success('已保存到历史记录')
      } catch (error) {
        console.error('Failed to save reading:', error)
      }
    },
    [user]
  )

  // 处理分析表单提交
  const handleAnalyzeSubmit = useCallback(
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

        if (user) {
          saveAnalyzedReading(data, analysisResult)
        }
      } else {
        toast.error(analysisResult.error || '分析失败，请重试')
        setViewState('analyze-form')
      }
    },
    [analyze, user, saveAnalyzedReading]
  )

  // 重置
  const handleReset = useCallback(() => {
    setViewState('camera')
    setResult(null)
    setFormData(null)
    setCapturedData(null)
  }, [])

  // 返回相机
  const handleBackToCamera = useCallback(() => {
    setViewState('camera')
    setCapturedData(null)
  }, [])

  // 相机视图
  if (viewState === 'camera') {
    return (
      <>
        <CameraView onCapture={handleCapture} />
        {/* 顶部用户菜单 */}
        <div className="fixed top-4 right-4 z-[60]">
          <div className="bg-white/90 backdrop-blur rounded-full">
            <UserMenu />
          </div>
        </div>
      </>
    )
  }

  // 预览视图 - 选择快速保存或 AI 分析
  if (viewState === 'preview' && capturedData) {
    return (
      <main className="h-dvh w-full max-w-lg mx-auto bg-black flex flex-col">
        {/* 图片预览 */}
        <div className="flex-1 relative">
          <img
            src={capturedData.imageBase64}
            alt="预览"
            className="w-full h-full object-contain"
          />
          {/* 返回按钮 */}
          <button
            type="button"
            onClick={handleBackToCamera}
            className="absolute top-4 left-4 p-2 rounded-full bg-black/30 backdrop-blur text-white"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* 底部操作栏 */}
        <div className="bg-neutral-900 px-4 py-6 pb-safe">
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1 h-14 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20"
              onClick={() => {
                if (!user) {
                  toast.error('请先登录后保存')
                  return
                }
                setShowQuickSaveModal(true)
              }}
            >
              <Save className="w-5 h-5 mr-2" />
              直接储存
            </Button>
            <Button
              className="flex-1 h-14 rounded-xl"
              onClick={handleStartAnalyze}
            >
              <Sparkles className="w-5 h-5 mr-2" />
              AI 分析
            </Button>
          </div>
          <p className="text-center text-xs text-neutral-500 mt-3">
            直接储存：快速记录 · AI 分析：深度解读
          </p>
        </div>

        {/* 快速保存弹窗 */}
        <QuickSaveModal
          open={showQuickSaveModal}
          onOpenChange={setShowQuickSaveModal}
          imageBase64={capturedData.imageBase64}
          takenAt={capturedData.takenAt}
          latitude={capturedData.latitude}
          longitude={capturedData.longitude}
          onSave={handleQuickSave}
        />
      </main>
    )
  }

  // 分析表单视图
  if (viewState === 'analyze-form' && capturedData) {
    return (
      <main className="min-h-dvh bg-background">
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-sm border-b">
          <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
            <button
              type="button"
              onClick={handleBackToCamera}
              className="flex items-center gap-1 text-sm text-muted-foreground"
            >
              <ArrowLeft className="w-4 h-4" />
              返回
            </button>
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-primary" />
              <span className="font-semibold">AI 分析</span>
            </div>
            <UserMenu />
          </div>
        </header>

        <div className="max-w-lg mx-auto px-4 py-6">
          <UploadForm
            onSubmit={handleAnalyzeSubmit}
            isLoading={isLoading}
            initialImage={capturedData.imageBase64}
            initialTakenAt={capturedData.takenAt}
            initialLatitude={capturedData.latitude}
            initialLongitude={capturedData.longitude}
          />
        </div>
      </main>
    )
  }

  // 加载视图
  if (viewState === 'loading') {
    return (
      <main className="min-h-dvh bg-background flex items-center justify-center">
        <div className="max-w-lg mx-auto px-4 w-full">
          <LoadingState
            status={loadingStatus}
            agentState={agentState}
            steps={steps}
          />
        </div>
      </main>
    )
  }

  // 结果视图
  if (viewState === 'result' && result?.analysis) {
    return (
      <main className="min-h-dvh bg-background">
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-sm border-b">
          <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-6 h-6 text-primary" />
              <h1 className="text-lg font-semibold">CityLens</h1>
            </div>
            <UserMenu />
          </div>
        </header>

        <div className="max-w-lg mx-auto px-4 py-6">
          <ResultView
            originalImage={result.originalImage!}
            annotatedImage={result.annotatedImage!}
            analysis={result.analysis}
            location={formData?.location || ''}
            userFeeling={formData?.userFeeling}
            onReset={handleReset}
          />
        </div>
      </main>
    )
  }

  // Fallback
  return null
}
