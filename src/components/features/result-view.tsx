'use client'

import { useState, useRef, useCallback } from 'react'
import { Download, Share2, RotateCcw, Quote, Maximize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DetailCard } from './detail-card'
import { InteractiveImage } from './interactive-image'
import { cn } from '@/lib/utils'
import type { AnalysisResult } from '@/types'

type ViewMode = 'original' | 'annotated' | 'interactive'

interface ResultViewProps {
  originalImage: string
  annotatedImage: string
  analysis: AnalysisResult
  location: string
  userFeeling?: string
  onReset: () => void
}

export function ResultView({
  originalImage,
  annotatedImage,
  analysis,
  location,
  userFeeling,
  onReset,
}: ResultViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('interactive')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const detailRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const hasAnnotations = annotatedImage !== originalImage
  const hasBoundingBoxes = analysis.details.some(d => d.boundingBox)

  // 获取当前显示的图片
  const getCurrentImage = () => {
    if (viewMode === 'annotated') return annotatedImage
    return originalImage
  }

  // 点击交互区域时滚动到对应的细节卡片
  const handleDetailClick = useCallback((detailId: number) => {
    const element = detailRefs.current.get(detailId)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      // 添加高亮效果
      element.classList.add('ring-2', 'ring-primary', 'ring-offset-2')
      setTimeout(() => {
        element.classList.remove('ring-2', 'ring-primary', 'ring-offset-2')
      }, 2000)
    }
  }, [])

  // 下载图片
  const handleDownload = () => {
    const link = document.createElement('a')
    link.href = getCurrentImage()
    link.download = `citylens-${Date.now()}.jpg`
    link.click()
  }

  // 分享（使用 Web Share API）
  const handleShare = async () => {
    if (navigator.share) {
      try {
        // 将 base64 转换为 blob
        const response = await fetch(getCurrentImage())
        const blob = await response.blob()
        const file = new File([blob], 'citylens.jpg', { type: 'image/jpeg' })

        await navigator.share({
          title: `CityLens - ${location}`,
          text: analysis.summary,
          files: [file],
        })
      } catch (error) {
        // 用户取消分享或不支持
        console.log('Share cancelled or failed:', error)
      }
    } else {
      // 降级：复制链接或提示
      handleDownload()
    }
  }

  return (
    <div className="space-y-4">
      {/* 图片展示区 */}
      <div className="relative rounded-xl overflow-hidden bg-muted">
        {/* 根据模式显示不同的图片 */}
        <div className="relative w-full">
          {viewMode === 'interactive' && hasBoundingBoxes ? (
            <InteractiveImage
              src={originalImage}
              details={analysis.details}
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
              {hasAnnotations && (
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
              {hasAnnotations && (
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
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 操作按钮 */}
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1 h-11" onClick={handleDownload}>
          <Download className="w-4 h-4 mr-2" />
          保存
        </Button>
        <Button variant="outline" className="flex-1 h-11" onClick={handleShare}>
          <Share2 className="w-4 h-4 mr-2" />
          分享
        </Button>
        <Button variant="outline" className="h-11 px-4" onClick={onReset}>
          <RotateCcw className="w-4 h-4" />
        </Button>
      </div>

      <Separator />

      {/* 总结 */}
      <Card className="bg-muted/30 border-none shadow-sm">
        <CardContent className="p-4">
          <p className="text-sm leading-relaxed text-foreground/90">{analysis.summary}</p>
        </CardContent>
      </Card>

      {/* 用户感受回应 */}
      {userFeeling && analysis.userFeelingResponse && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex gap-3">
              <Quote className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  你说：&ldquo;{userFeeling}&rdquo;
                </p>
                <p className="text-sm leading-relaxed">
                  {analysis.userFeelingResponse}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 细节列表 */}
      <div className="space-y-3">
        {analysis.details.length > 0 ? (
          <>
            <h2 className="text-lg font-semibold">
              发现 {analysis.details.length} 个城市细节
            </h2>
            <div className="space-y-3">
              {analysis.details.map((detail, index) => (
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
                    location={location}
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
              <p className="text-sm text-muted-foreground mt-2">
                试试上传一张包含街道、建筑、商铺等元素的街景照片
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
