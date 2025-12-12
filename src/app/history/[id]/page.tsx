'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import {
  Compass,
  ArrowLeft,
  MapPin,
  Calendar,
  Loader2,
  Download,
  Share2,
  Quote,
  Maximize2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { UserMenu } from '@/components/features/user-menu'
import { DetailCard } from '@/components/features/detail-card'
import { InteractiveImage } from '@/components/features/interactive-image'
import { useAuth } from '@/contexts/auth-context'
import { getReading } from '@/services/readings'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { DbReading } from '@/types/database'

type ViewMode = 'original' | 'annotated' | 'interactive'

export default function ReadingDetailPage() {
  const router = useRouter()
  const params = useParams()
  const { user, isLoading: isAuthLoading } = useAuth()
  const [reading, setReading] = useState<DbReading | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('interactive')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const detailRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const id = params.id as string

  // 加载记录
  useEffect(() => {
    if (isAuthLoading) return

    if (!user) {
      router.push('/')
      return
    }

    const loadReading = async () => {
      try {
        const data = await getReading(id)
        if (!data) {
          toast.error('记录不存在')
          router.push('/history')
          return
        }
        // 检查是否是当前用户的记录
        if (data.user_id !== user.id) {
          toast.error('无权限查看')
          router.push('/history')
          return
        }
        setReading(data)
      } catch (error) {
        console.error('Failed to load reading:', error)
        toast.error('加载失败')
        router.push('/history')
      } finally {
        setIsLoading(false)
      }
    }

    loadReading()
  }, [id, user, isAuthLoading, router])

  // 格式化日期
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  // 点击交互区域时滚动到对应的细节卡片
  const handleDetailClick = useCallback((detailId: number) => {
    const element = detailRefs.current.get(detailId)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      element.classList.add('ring-2', 'ring-primary', 'ring-offset-2')
      setTimeout(() => {
        element.classList.remove('ring-2', 'ring-primary', 'ring-offset-2')
      }, 2000)
    }
  }, [])

  // 下载图片
  const handleDownload = () => {
    if (!reading) return
    const link = document.createElement('a')
    link.href = reading.image_url
    link.download = `citylens-${reading.id}.jpg`
    link.click()
  }

  // 分享
  const handleShare = async () => {
    if (!reading) return
    if (navigator.share) {
      try {
        const response = await fetch(reading.image_url)
        const blob = await response.blob()
        const file = new File([blob], 'citylens.jpg', { type: 'image/jpeg' })

        await navigator.share({
          title: `CityLens - ${reading.location_text}`,
          text: reading.analysis?.summary || reading.location_text,
          files: [file],
        })
      } catch (error) {
        console.log('Share cancelled or failed:', error)
      }
    } else {
      handleDownload()
    }
  }

  if (isAuthLoading || isLoading) {
    return (
      <main className="min-h-dvh bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </main>
    )
  }

  if (!reading) {
    return null
  }

  // 判断记录类型
  const isQuickReading = reading.reading_type === 'quick' || !reading.analysis
  const hasBoundingBoxes = reading.analysis?.details?.some((d) => d.boundingBox) ?? false
  const hasAnnotatedImage = !!reading.annotated_image_url

  // 获取当前显示的图片
  const getCurrentImage = () => {
    if (viewMode === 'annotated' && reading.annotated_image_url) {
      return reading.annotated_image_url
    }
    return reading.image_url
  }

  return (
    <main className="min-h-dvh bg-background">
      {/* 头部 */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-sm border-b">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link href="/">
              <Compass className="w-6 h-6 text-primary" />
            </Link>
            <h1 className="text-lg font-semibold">
              {isQuickReading ? '观察记录' : '分析详情'}
            </h1>
          </div>
          <UserMenu />
        </div>
      </header>

      {/* 主内容区 */}
      <div className="max-w-lg mx-auto px-4 py-6">
        {/* 返回按钮 */}
        <Button
          variant="ghost"
          size="sm"
          className="mb-4 -ml-2"
          onClick={() => router.push('/history')}
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          返回历史记录
        </Button>

        {/* 位置和时间信息 */}
        <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
          <div className="flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            <span>{reading.location_text}</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="w-4 h-4" />
            <span>{formatDate(reading.created_at)}</span>
          </div>
        </div>

        {/* 图片展示区 */}
        <div className="relative rounded-xl overflow-hidden bg-muted">
          <div className="relative w-full">
            {viewMode === 'interactive' && hasBoundingBoxes && reading.analysis?.details ? (
              <InteractiveImage
                src={reading.image_url}
                details={reading.analysis.details}
                onDetailClick={handleDetailClick}
              />
            ) : (
              <img
                src={getCurrentImage()}
                alt="街景分析"
                className="w-full h-auto object-contain cursor-pointer"
                onClick={() => setIsFullscreen(true)}
              />
            )}
          </div>

          {/* 图片控制栏 */}
          <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/60 to-transparent">
            <div className="flex items-center justify-between">
              {/* 模式切换 */}
              <div className="flex rounded-lg overflow-hidden bg-black/30 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setViewMode('original')}
                  className={cn(
                    'px-3 py-2 text-sm font-medium text-white transition-colors',
                    viewMode === 'original' && 'bg-white/25'
                  )}
                >
                  原图
                </button>
                {hasAnnotatedImage && (
                  <button
                    type="button"
                    onClick={() => setViewMode('annotated')}
                    className={cn(
                      'px-3 py-2 text-sm font-medium text-white transition-colors',
                      viewMode === 'annotated' && 'bg-white/25'
                    )}
                  >
                    标注
                  </button>
                )}
                {hasBoundingBoxes && (
                  <button
                    type="button"
                    onClick={() => setViewMode('interactive')}
                    className={cn(
                      'px-3 py-2 text-sm font-medium text-white transition-colors',
                      viewMode === 'interactive' && 'bg-white/25'
                    )}
                  >
                    交互
                  </button>
                )}
              </div>

              {/* 全屏按钮 */}
              {viewMode !== 'interactive' && (
                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  className="p-2 rounded-lg bg-black/30 backdrop-blur-sm text-white hover:bg-black/50 transition-colors"
                >
                  <Maximize2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 全屏查看对话框 */}
        <Dialog open={isFullscreen} onOpenChange={setIsFullscreen}>
          <DialogContent className="max-w-[95vw] max-h-[95vh] p-0 bg-black/95 border-none">
            <DialogTitle className="sr-only">全屏查看图片</DialogTitle>
            <div className="relative w-full h-full flex items-center justify-center p-4">
              <img
                src={getCurrentImage()}
                alt="街景分析"
                className="max-w-full max-h-[85vh] object-contain"
              />
              {/* 全屏模式下的切换按钮 */}
              {hasAnnotatedImage && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex rounded-lg overflow-hidden bg-black/50 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => setViewMode('original')}
                    className={cn(
                      'px-4 py-2.5 text-sm font-medium text-white transition-colors',
                      viewMode === 'original' && 'bg-white/25'
                    )}
                  >
                    原图
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('annotated')}
                    className={cn(
                      'px-4 py-2.5 text-sm font-medium text-white transition-colors',
                      viewMode === 'annotated' && 'bg-white/25'
                    )}
                  >
                    标注
                  </button>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* 操作按钮 */}
        <div className="flex gap-3 mt-4">
          <Button variant="outline" className="flex-1 h-11" onClick={handleDownload}>
            <Download className="w-4 h-4 mr-2" />
            保存
          </Button>
          <Button variant="outline" className="flex-1 h-11" onClick={handleShare}>
            <Share2 className="w-4 h-4 mr-2" />
            分享
          </Button>
        </div>

        <Separator className="my-4" />

        {/* 用户感受（快速记录显示） */}
        {reading.user_feeling && isQuickReading && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="p-4">
              <div className="flex gap-3">
                <Quote className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <p className="text-sm leading-relaxed">
                  {reading.user_feeling}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* AI 分析内容（仅分析记录显示） */}
        {!isQuickReading && reading.analysis && (
          <>
            {/* 总结 */}
            <Card className="bg-muted/30 border-none shadow-sm">
              <CardContent className="p-4">
                <p className="text-sm leading-relaxed text-foreground/90">
                  {reading.analysis.summary}
                </p>
              </CardContent>
            </Card>

            {/* 用户感受回应 */}
            {reading.user_feeling && reading.analysis.userFeelingResponse && (
              <Card className="border-primary/20 bg-primary/5 mt-4">
                <CardContent className="p-4">
                  <div className="flex gap-3">
                    <Quote className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        你说：&ldquo;{reading.user_feeling}&rdquo;
                      </p>
                      <p className="text-sm leading-relaxed">
                        {reading.analysis.userFeelingResponse}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 细节列表 */}
            <div className="space-y-3 mt-4">
              {reading.analysis.details && reading.analysis.details.length > 0 ? (
                <>
                  <h2 className="text-lg font-semibold">
                    发现 {reading.analysis.details.length} 个城市细节
                  </h2>
                  <div className="space-y-3">
                    {reading.analysis.details.map((detail, index) => (
                      <div
                        key={detail.id}
                        ref={(el) => {
                          if (el) detailRefs.current.set(detail.id, el)
                        }}
                        className="transition-all duration-300"
                      >
                        <DetailCard
                          detail={detail}
                          index={index}
                          defaultExpanded={index === 0}
                          location={reading.location_text}
                        />
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="p-6 text-center">
                    <p className="text-muted-foreground">
                      这张图片中没有发现明显的城市细节可供分析
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}
