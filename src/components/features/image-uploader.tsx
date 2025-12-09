'use client'

import { useCallback, useState, useRef } from 'react'
import { Upload, Camera, X, ImageIcon } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import exifr from 'exifr'
import { cn } from '@/lib/utils'

// 图片元数据
export interface ImageMetadata {
  takenAt?: string  // YYYY-MM-DD 格式
  latitude?: number
  longitude?: number
}

interface ImageUploaderProps {
  value: string | null
  onChange: (base64: string | null) => void
  onMetadataExtracted?: (metadata: ImageMetadata) => void
  disabled?: boolean
}

export function ImageUploader({ value, onChange, onMetadataExtracted, disabled }: ImageUploaderProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // 提取 EXIF 元数据
  const extractMetadata = useCallback(async (file: File): Promise<ImageMetadata> => {
    const metadata: ImageMetadata = {}

    try {
      // 提取 EXIF 数据
      const exif = await exifr.parse(file, {
        pick: ['DateTimeOriginal', 'CreateDate', 'GPSLatitude', 'GPSLongitude'],
        gps: true,  // 自动转换 GPS 坐标为十进制
      })

      if (exif) {
        // 提取拍摄时间
        const dateTime = exif.DateTimeOriginal || exif.CreateDate
        if (dateTime instanceof Date) {
          // 转换为 YYYY-MM-DD 格式
          metadata.takenAt = dateTime.toISOString().split('T')[0]
        }

        // 提取 GPS 坐标
        if (typeof exif.latitude === 'number' && typeof exif.longitude === 'number') {
          metadata.latitude = exif.latitude
          metadata.longitude = exif.longitude
        }
      }
    } catch (error) {
      console.log('EXIF extraction failed:', error)
      // EXIF 提取失败不影响图片上传
    }

    return metadata
  }, [])

  // 压缩并转换图片
  const processImage = useCallback(
    async (file: File) => {
      setIsCompressing(true)
      try {
        // 先提取 EXIF 元数据（压缩前，因为压缩可能会丢失 EXIF）
        const metadata = await extractMetadata(file)
        if (onMetadataExtracted && (metadata.takenAt || metadata.latitude)) {
          onMetadataExtracted(metadata)
        }

        // 压缩选项
        const options = {
          maxSizeMB: 2,
          maxWidthOrHeight: 2048,
          useWebWorker: true,
          fileType: 'image/jpeg' as const,
        }

        const compressedFile = await imageCompression(file, options)

        // 转换为 base64
        const reader = new FileReader()
        reader.onload = (e) => {
          const base64 = e.target?.result as string
          onChange(base64)
        }
        reader.readAsDataURL(compressedFile)
      } catch (error) {
        console.error('Image compression failed:', error)
        // 如果压缩失败，直接使用原图
        const reader = new FileReader()
        reader.onload = (e) => {
          const base64 = e.target?.result as string
          onChange(base64)
        }
        reader.readAsDataURL(file)
      } finally {
        setIsCompressing(false)
      }
    },
    [onChange, onMetadataExtracted, extractMetadata]
  )

  // 处理文件选择
  const handleFileSelect = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return

      const file = files[0]
      if (!file.type.startsWith('image/')) {
        alert('请选择图片文件')
        return
      }

      processImage(file)
    },
    [processImage]
  )

  // 拖拽处理
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      handleFileSelect(e.dataTransfer.files)
    },
    [handleFileSelect]
  )

  // 清除图片
  const handleClear = useCallback(() => {
    onChange(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [onChange])

  // 有图片时显示预览 - 完整显示图片
  if (value) {
    return (
      <div className="relative w-full rounded-xl overflow-hidden bg-muted">
        <img
          src={value}
          alt="预览"
          className="w-full h-auto object-contain max-h-[60vh]"
        />
        {!disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute top-3 right-3 p-2.5 rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors backdrop-blur-sm"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
    )
  }

  // 上传区域
  return (
    <div
      className={cn(
        'relative w-full min-h-[200px] rounded-xl border-2 border-dashed transition-all',
        'flex flex-col items-center justify-center gap-4 py-10',
        isDragging
          ? 'border-primary bg-primary/5'
          : 'border-muted-foreground/25 hover:border-muted-foreground/50',
        disabled && 'opacity-50 cursor-not-allowed',
        isCompressing && 'pointer-events-none'
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFileSelect(e.target.files)}
        disabled={disabled}
      />

      {isCompressing ? (
        <>
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">正在处理图片...</p>
        </>
      ) : (
        <>
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <ImageIcon className="w-8 h-8 text-muted-foreground" />
          </div>

          <div className="text-center px-4">
            <p className="text-base font-medium mb-1">上传街景照片</p>
            <p className="text-sm text-muted-foreground mb-4">
              拖拽图片到这里，或点击下方按钮
            </p>

            <div className="flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                className={cn(
                  'flex items-center gap-2 px-5 py-2.5 rounded-full',
                  'bg-primary text-primary-foreground',
                  'hover:bg-primary/90 transition-colors',
                  'text-sm font-medium shadow-sm'
                )}
              >
                <Upload className="w-4 h-4" />
                选择图片
              </button>

              <button
                type="button"
                onClick={() => {
                  // 移动端拍照
                  if (fileInputRef.current) {
                    fileInputRef.current.capture = 'environment'
                    fileInputRef.current.click()
                  }
                }}
                disabled={disabled}
                className={cn(
                  'flex items-center gap-2 px-5 py-2.5 rounded-full',
                  'bg-secondary text-secondary-foreground',
                  'hover:bg-secondary/80 transition-colors',
                  'text-sm font-medium shadow-sm'
                )}
              >
                <Camera className="w-4 h-4" />
                拍照
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
