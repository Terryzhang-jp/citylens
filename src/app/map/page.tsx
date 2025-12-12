'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ArrowLeft, Loader2, MapPin, X, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { getUserReadings } from '@/services/readings'
import { toast } from 'sonner'
import type { DbReading } from '@/types/database'

// 动态导入地图组件
const MapView = dynamic(() => import('@/components/features/map-view'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-neutral-100">
      <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
    </div>
  ),
})

export default function MapPage() {
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()
  const [readings, setReadings] = useState<DbReading[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedReading, setSelectedReading] = useState<DbReading | null>(null)

  useEffect(() => {
    if (isAuthLoading) return

    if (!user) {
      router.push('/')
      return
    }

    const loadReadings = async () => {
      try {
        const data = await getUserReadings(user.id, 100)
        const withCoords = data.filter((r) => r.latitude && r.longitude)
        setReadings(withCoords)
      } catch (error) {
        console.error('Failed to load readings:', error)
        toast.error('加载失败')
      } finally {
        setIsLoading(false)
      }
    }

    loadReadings()
  }, [user, isAuthLoading, router])

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
    })
  }

  if (isAuthLoading || isLoading) {
    return (
      <main className="h-dvh bg-neutral-100 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
      </main>
    )
  }

  return (
    <main className="h-dvh w-full max-w-lg mx-auto relative bg-neutral-100 overflow-hidden">
      {/* 全屏地图 */}
      <div className="absolute inset-0">
        {readings.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center p-8">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-neutral-200 flex items-center justify-center mx-auto mb-4">
                <MapPin className="w-8 h-8 text-neutral-400" />
              </div>
              <p className="text-neutral-600 font-medium mb-2">还没有观察记录</p>
              <p className="text-sm text-neutral-400 mb-6">
                上传带定位的照片开始记录
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push('/')}
              >
                开始探索
              </Button>
            </div>
          </div>
        ) : (
          <MapView
            readings={readings}
            selectedId={selectedReading?.id}
            onMarkerClick={(reading) => setSelectedReading(reading)}
          />
        )}
      </div>

      {/* 顶部导航栏 */}
      <div className="absolute top-0 left-0 right-0 z-[1000]">
        <div className="flex items-center justify-between p-4">
          <Button
            variant="secondary"
            size="icon"
            className="h-10 w-10 rounded-full bg-white/90 backdrop-blur shadow-sm"
            onClick={() => router.back()}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>

          {readings.length > 0 && (
            <div className="bg-white/90 backdrop-blur rounded-full px-4 py-2 shadow-sm">
              <span className="text-sm font-medium">{readings.length}</span>
              <span className="text-sm text-neutral-500 ml-1">个观察</span>
            </div>
          )}
        </div>
      </div>

      {/* 底部详情卡片 */}
      {selectedReading && (
        <div className="absolute bottom-0 left-0 right-0 z-[1000] p-4">
          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            {/* 关闭按钮 */}
            <button
              type="button"
              onClick={() => setSelectedReading(null)}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/5 flex items-center justify-center"
            >
              <X className="w-4 h-4 text-neutral-500" />
            </button>

            <div
              className="flex gap-3 p-3 cursor-pointer active:bg-neutral-50 transition-colors"
              onClick={() => router.push(`/history/${selectedReading.id}`)}
            >
              {/* 缩略图 */}
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-neutral-100 shrink-0">
                <img
                  src={selectedReading.image_url}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>

              {/* 信息 */}
              <div className="flex-1 min-w-0 py-1">
                <div className="flex items-center gap-1.5 text-neutral-500 text-xs mb-1">
                  <MapPin className="w-3 h-3" />
                  <span className="truncate">{selectedReading.location_text}</span>
                  <span className="text-neutral-300">·</span>
                  <span className="shrink-0">{formatDate(selectedReading.created_at)}</span>
                </div>
                <p className="text-sm text-neutral-800 line-clamp-2 leading-relaxed">
                  {selectedReading.analysis?.summary || selectedReading.user_feeling || selectedReading.location_text}
                </p>
              </div>

              {/* 箭头 */}
              <div className="flex items-center shrink-0">
                <ChevronRight className="w-5 h-5 text-neutral-300" />
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
