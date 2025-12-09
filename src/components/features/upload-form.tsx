'use client'

import { useState, useCallback } from 'react'
import { MapPin, Clock, MessageSquare, Loader2, Sparkles, Focus, HelpCircle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { ImageUploader, type ImageMetadata } from './image-uploader'
import { FocusSelector } from './focus-selector'
import { validateLocation } from '@/lib/validators'
import { reverseGeocode } from '@/lib/geocoding'
import { toast } from 'sonner'
import type { FocusAreaId } from '@/types'

interface UploadFormProps {
  onSubmit: (data: {
    imageBase64: string
    location: string
    takenAt?: string
    userFeeling?: string
    focusAreas?: FocusAreaId[]
    customQuestion?: string
  }) => void
  isLoading: boolean
}

export function UploadForm({ onSubmit, isLoading }: UploadFormProps) {
  const [imageBase64, setImageBase64] = useState<string | null>(null)
  const [location, setLocation] = useState('')
  const [takenAt, setTakenAt] = useState('')
  const [userFeeling, setUserFeeling] = useState('')
  const [focusAreas, setFocusAreas] = useState<FocusAreaId[]>([])
  const [customQuestion, setCustomQuestion] = useState('')
  const [isGeocodingLocation, setIsGeocodingLocation] = useState(false)

  // 处理图片元数据提取
  const handleMetadataExtracted = useCallback(async (metadata: ImageMetadata) => {
    // 自动填充拍摄时间
    if (metadata.takenAt) {
      setTakenAt(metadata.takenAt)
      toast.success('已自动识别拍摄时间')
    }

    // 如果有 GPS 坐标，进行逆地理编码获取地址
    if (metadata.latitude && metadata.longitude) {
      setIsGeocodingLocation(true)
      try {
        const result = await reverseGeocode(metadata.latitude, metadata.longitude)
        if (result?.location) {
          setLocation(result.location)
          toast.success('已自动识别拍摄地点')
        }
      } catch (error) {
        console.error('Geocoding failed:', error)
      } finally {
        setIsGeocodingLocation(false)
      }
    }
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    // 验证图片
    if (!imageBase64) {
      toast.error('请上传街景照片')
      return
    }

    // 验证地点
    const locationValidation = validateLocation(location)
    if (!locationValidation.valid) {
      toast.error(locationValidation.message)
      return
    }
    if (locationValidation.warning) {
      toast.warning(locationValidation.warning)
    }

    onSubmit({
      imageBase64,
      location: location.trim(),
      takenAt: takenAt || undefined,
      userFeeling: userFeeling.trim() || undefined,
      focusAreas: focusAreas.length > 0 ? focusAreas : undefined,
      customQuestion: customQuestion.trim() || undefined,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* 图片上传 */}
      <div className="space-y-2">
        <Label className="text-base font-medium">街景照片</Label>
        <ImageUploader
          value={imageBase64}
          onChange={setImageBase64}
          onMetadataExtracted={handleMetadataExtracted}
          disabled={isLoading}
        />
      </div>

      {/* 地点输入 */}
      <div className="space-y-2">
        <Label htmlFor="location" className="text-base font-medium flex items-center gap-2">
          <MapPin className="w-4 h-4" />
          地点 <span className="text-destructive">*</span>
          {isGeocodingLocation && (
            <span className="text-xs text-muted-foreground font-normal flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              识别中...
            </span>
          )}
        </Label>
        <Input
          id="location"
          placeholder="如：东京 浅草、上海 武康路"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          disabled={isLoading || isGeocodingLocation}
          className="h-12"
        />
        <p className="text-xs text-muted-foreground">
          越详细的地点信息，AI 解读越准确。上传带 GPS 的照片可自动识别
        </p>
      </div>

      {/* 兴趣点选择 */}
      <div className="space-y-2">
        <Label className="text-base font-medium flex items-center gap-2">
          <Focus className="w-4 h-4" />
          你想了解什么？
          <span className="text-xs text-muted-foreground font-normal">（可选，最多3个）</span>
        </Label>
        <FocusSelector
          value={focusAreas}
          onChange={setFocusAreas}
          disabled={isLoading}
          maxSelection={3}
        />
      </div>

      {/* 自定义问题（可选） */}
      <div className="space-y-2">
        <Label htmlFor="customQuestion" className="text-base font-medium flex items-center gap-2">
          <HelpCircle className="w-4 h-4" />
          具体问题
          <span className="text-xs text-muted-foreground font-normal">（可选）</span>
        </Label>
        <Input
          id="customQuestion"
          placeholder="例如：这条街的招牌设计有什么特点？"
          value={customQuestion}
          onChange={(e) => setCustomQuestion(e.target.value)}
          disabled={isLoading}
          className="h-12"
        />
      </div>

      {/* 拍摄时间（可选） */}
      <div className="space-y-2">
        <Label htmlFor="takenAt" className="text-base font-medium flex items-center gap-2">
          <Clock className="w-4 h-4" />
          拍摄时间
          <span className="text-xs text-muted-foreground font-normal">（可选，可从照片自动识别）</span>
        </Label>
        <Input
          id="takenAt"
          type="date"
          value={takenAt}
          onChange={(e) => setTakenAt(e.target.value)}
          disabled={isLoading}
          className="h-12"
        />
      </div>

      {/* 个人感受（可选） */}
      <div className="space-y-2">
        <Label htmlFor="userFeeling" className="text-base font-medium flex items-center gap-2">
          <MessageSquare className="w-4 h-4" />
          你的感受
          <span className="text-xs text-muted-foreground font-normal">（可选）</span>
        </Label>
        <Textarea
          id="userFeeling"
          placeholder="这里让我感觉很安静..."
          value={userFeeling}
          onChange={(e) => setUserFeeling(e.target.value)}
          disabled={isLoading}
          maxLength={200}
          rows={3}
          className="resize-none"
        />
        <p className="text-xs text-muted-foreground text-right">
          {userFeeling.length}/200
        </p>
      </div>

      {/* 提交按钮 */}
      <Button
        type="submit"
        size="lg"
        className="w-full h-14 text-base font-medium"
        disabled={isLoading || !imageBase64}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            AI 正在解读...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5 mr-2" />
            开始解读
          </>
        )}
      </Button>
    </form>
  )
}
