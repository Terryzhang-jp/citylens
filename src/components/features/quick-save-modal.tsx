'use client'

import { useState, useEffect } from 'react'
import { MapPin, Calendar, Loader2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { reverseGeocode, getBrowserLocation } from '@/lib/geocoding'

interface QuickSaveModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  imageBase64: string
  takenAt?: string
  latitude?: number
  longitude?: number
  onSave: (data: {
    locationText: string
    latitude?: number
    longitude?: number
    takenAt?: string
    userFeeling?: string
  }) => Promise<void>
}

export function QuickSaveModal({
  open,
  onOpenChange,
  imageBase64,
  takenAt: initialTakenAt,
  latitude: initialLatitude,
  longitude: initialLongitude,
  onSave,
}: QuickSaveModalProps) {
  const [locationText, setLocationText] = useState('')
  const [latitude, setLatitude] = useState<number | undefined>(initialLatitude)
  const [longitude, setLongitude] = useState<number | undefined>(initialLongitude)
  const [takenAt, setTakenAt] = useState(initialTakenAt || new Date().toISOString().split('T')[0])
  const [userFeeling, setUserFeeling] = useState('')
  const [isLocating, setIsLocating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // 自动获取位置
  useEffect(() => {
    if (!open) return

    const getLocation = async () => {
      // 如果已有坐标，直接逆地理编码
      if (initialLatitude && initialLongitude) {
        setIsLocating(true)
        try {
          const result = await reverseGeocode(initialLatitude, initialLongitude)
          if (result?.location) {
            setLocationText(result.location)
          }
        } catch (error) {
          console.error('Reverse geocode failed:', error)
        } finally {
          setIsLocating(false)
        }
        return
      }

      // 否则尝试获取浏览器定位
      setIsLocating(true)
      try {
        const position = await getBrowserLocation()
        setLatitude(position.latitude)
        setLongitude(position.longitude)

        const result = await reverseGeocode(position.latitude, position.longitude)
        if (result?.location) {
          setLocationText(result.location)
        }
      } catch (error) {
        console.error('Location failed:', error)
        // 定位失败，用户需要手动输入
      } finally {
        setIsLocating(false)
      }
    }

    getLocation()
  }, [open, initialLatitude, initialLongitude])

  // 重置状态
  useEffect(() => {
    if (open) {
      setLatitude(initialLatitude)
      setLongitude(initialLongitude)
      setTakenAt(initialTakenAt || new Date().toISOString().split('T')[0])
      setUserFeeling('')
      if (!initialLatitude || !initialLongitude) {
        setLocationText('')
      }
    }
  }, [open, initialLatitude, initialLongitude, initialTakenAt])

  // 格式化日期显示
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  // 保存
  const handleSave = async () => {
    if (!locationText.trim()) return

    setIsSaving(true)
    try {
      await onSave({
        locationText: locationText.trim(),
        latitude,
        longitude,
        takenAt,
        userFeeling: userFeeling.trim() || undefined,
      })
      onOpenChange(false)
    } catch (error) {
      console.error('Save failed:', error)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-4 p-0 gap-0 rounded-2xl overflow-hidden">
        <DialogTitle className="sr-only">保存观察</DialogTitle>

        {/* 关闭按钮 */}
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/10 flex items-center justify-center"
        >
          <X className="w-4 h-4 text-neutral-600" />
        </button>

        {/* 图片预览 */}
        <div className="aspect-[4/3] bg-neutral-100">
          <img
            src={imageBase64}
            alt="预览"
            className="w-full h-full object-cover"
          />
        </div>

        {/* 信息区域 */}
        <div className="p-4 space-y-4">
          {/* 地点 */}
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-neutral-400 mt-0.5 shrink-0" />
            <div className="flex-1">
              {isLocating ? (
                <div className="flex items-center gap-2 text-sm text-neutral-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在获取位置...
                </div>
              ) : (
                <input
                  type="text"
                  placeholder="输入地点名称..."
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  className="w-full text-sm bg-transparent border-none outline-none placeholder:text-neutral-400"
                />
              )}
            </div>
          </div>

          {/* 时间 */}
          <div className="flex items-center gap-3">
            <Calendar className="w-5 h-5 text-neutral-400 shrink-0" />
            <span className="text-sm text-neutral-600">{formatDate(takenAt)}</span>
          </div>

          {/* 感受输入 */}
          <div>
            <Textarea
              placeholder="记录此刻的感受...（可选）"
              value={userFeeling}
              onChange={(e) => setUserFeeling(e.target.value)}
              className="min-h-[80px] resize-none border-neutral-200 focus:border-neutral-400 focus:ring-0 text-sm"
              maxLength={200}
            />
            <p className="text-xs text-neutral-400 text-right mt-1">
              {userFeeling.length}/200
            </p>
          </div>

          {/* 保存按钮 */}
          <Button
            className="w-full h-12 rounded-xl font-medium"
            onClick={handleSave}
            disabled={!locationText.trim() || isSaving}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                保存中...
              </>
            ) : (
              '保存'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
