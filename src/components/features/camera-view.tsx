'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { ImagePlus, SwitchCamera, Compass, Grid3X3, Circle, Eye } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import exifr from 'exifr'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/slider'
import { ObserveMode } from './observe-mode'

export interface CapturedImage {
  base64: string
  takenAt?: string
  latitude?: number
  longitude?: number
}

interface CameraViewProps {
  onCapture: (image: CapturedImage) => void
  onClose?: () => void
}

// 滤镜预设定义
interface FilterPreset {
  id: string
  name: string
  nameEn: string
  // 滤镜参数（用于强度插值）
  grayscale?: number
  sepia?: number
  saturate?: number
  contrast?: number
  brightness?: number
  hueRotate?: number
}

const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'normal',
    name: '原片',
    nameEn: 'Normal',
  },
  {
    id: 'bw',
    name: '黑白',
    nameEn: 'B&W',
    grayscale: 100,
    contrast: 1.1,
  },
  {
    id: 'film',
    name: '胶片',
    nameEn: 'Film',
    saturate: 0.85,
    contrast: 1.05,
    brightness: 1.05,
    sepia: 15,
  },
  {
    id: 'cinematic',
    name: '电影',
    nameEn: 'Cinematic',
    saturate: 0.9,
    contrast: 1.15,
    brightness: 0.95,
    sepia: 10,
  },
  {
    id: 'vintage',
    name: '复古',
    nameEn: 'Vintage',
    sepia: 35,
    contrast: 0.9,
    brightness: 1.05,
    saturate: 0.9,
  },
  {
    id: 'vivid',
    name: '鲜艳',
    nameEn: 'Vivid',
    saturate: 1.4,
    contrast: 1.1,
    brightness: 1.02,
  },
  {
    id: 'cool',
    name: '冷调',
    nameEn: 'Cool',
    saturate: 0.9,
    brightness: 1.02,
    hueRotate: -10,
    contrast: 1.05,
  },
]

// 构图辅助线类型
type GridType = 'none' | 'thirds' | 'golden'

// 根据滤镜参数和强度生成 CSS filter 字符串
function buildFilterString(preset: FilterPreset, intensity: number): string {
  if (preset.id === 'normal' || intensity === 0) return 'none'

  const scale = intensity / 100
  const parts: string[] = []

  if (preset.grayscale !== undefined) {
    parts.push(`grayscale(${preset.grayscale * scale}%)`)
  }
  if (preset.sepia !== undefined) {
    parts.push(`sepia(${preset.sepia * scale}%)`)
  }
  if (preset.saturate !== undefined) {
    // saturate 默认值是 1，需要从 1 插值
    const value = 1 + (preset.saturate - 1) * scale
    parts.push(`saturate(${value})`)
  }
  if (preset.contrast !== undefined) {
    const value = 1 + (preset.contrast - 1) * scale
    parts.push(`contrast(${value})`)
  }
  if (preset.brightness !== undefined) {
    const value = 1 + (preset.brightness - 1) * scale
    parts.push(`brightness(${value})`)
  }
  if (preset.hueRotate !== undefined) {
    parts.push(`hue-rotate(${preset.hueRotate * scale}deg)`)
  }

  return parts.length > 0 ? parts.join(' ') : 'none'
}

// 取景框角落组件
function ViewfinderCorner({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const positionClasses = {
    tl: 'top-0 left-0 border-t-2 border-l-2 rounded-tl-2xl',
    tr: 'top-0 right-0 border-t-2 border-r-2 rounded-tr-2xl',
    bl: 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl',
    br: 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-2xl',
  }

  return (
    <div
      className={cn(
        'absolute w-8 h-8 border-primary',
        positionClasses[position]
      )}
    />
  )
}

// 三分法网格
function ThirdsGrid() {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {/* 垂直线 */}
      <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/40" />
      <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/40" />
      {/* 水平线 */}
      <div className="absolute top-1/3 left-0 right-0 h-px bg-white/40" />
      <div className="absolute top-2/3 left-0 right-0 h-px bg-white/40" />
    </div>
  )
}

// 黄金分割网格 (约 0.382 和 0.618)
function GoldenGrid() {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {/* 垂直线 */}
      <div className="absolute left-[38.2%] top-0 bottom-0 w-px bg-amber-400/50" />
      <div className="absolute left-[61.8%] top-0 bottom-0 w-px bg-amber-400/50" />
      {/* 水平线 */}
      <div className="absolute top-[38.2%] left-0 right-0 h-px bg-amber-400/50" />
      <div className="absolute top-[61.8%] left-0 right-0 h-px bg-amber-400/50" />
    </div>
  )
}

export function CameraView({ onCapture, onClose }: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const viewfinderRef = useRef<HTMLDivElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isCapturing, setIsCapturing] = useState(false)

  // 滤镜状态
  const [currentFilterIndex, setCurrentFilterIndex] = useState(0)
  const [filterIntensity, setFilterIntensity] = useState(100)
  const [showFilterName, setShowFilterName] = useState(false)
  const filterNameTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // 构图辅助线状态
  const [gridType, setGridType] = useState<GridType>('none')

  // 观察模式状态
  const [isObserveMode, setIsObserveMode] = useState(false)
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const isLongPressRef = useRef(false)

  // 取景框尺寸（用于观察模式）
  const [viewfinderSize, setViewfinderSize] = useState({ width: 0, height: 0 })

  // 滑动手势状态
  const touchStartX = useRef<number>(0)
  const touchEndX = useRef<number>(0)

  const currentFilter = FILTER_PRESETS[currentFilterIndex]
  const currentFilterString = buildFilterString(currentFilter, filterIntensity)

  // 显示滤镜名称（带自动隐藏）
  const showFilterNameTemporarily = useCallback(() => {
    setShowFilterName(true)
    if (filterNameTimeoutRef.current) {
      clearTimeout(filterNameTimeoutRef.current)
    }
    filterNameTimeoutRef.current = setTimeout(() => {
      setShowFilterName(false)
    }, 1500)
  }, [])

  // 切换到下一个滤镜
  const nextFilter = useCallback(() => {
    setCurrentFilterIndex((prev) => (prev + 1) % FILTER_PRESETS.length)
    setFilterIntensity(100) // 重置强度
    showFilterNameTemporarily()
  }, [showFilterNameTemporarily])

  // 切换到上一个滤镜
  const prevFilter = useCallback(() => {
    setCurrentFilterIndex((prev) => (prev - 1 + FILTER_PRESETS.length) % FILTER_PRESETS.length)
    setFilterIntensity(100) // 重置强度
    showFilterNameTemporarily()
  }, [showFilterNameTemporarily])

  // 处理触摸开始
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
  }, [])

  // 处理触摸结束
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    touchEndX.current = e.changedTouches[0].clientX
    const diff = touchStartX.current - touchEndX.current
    const threshold = 50 // 最小滑动距离

    if (Math.abs(diff) > threshold) {
      if (diff > 0) {
        // 向左滑动 -> 下一个滤镜
        nextFilter()
      } else {
        // 向右滑动 -> 上一个滤镜
        prevFilter()
      }
    }
  }, [nextFilter, prevFilter])

  // 切换构图辅助线
  const toggleGrid = useCallback(() => {
    setGridType((prev) => {
      if (prev === 'none') return 'thirds'
      if (prev === 'thirds') return 'golden'
      return 'none'
    })
  }, [])

  // 退出观察模式
  const exitObserveMode = useCallback(() => {
    setIsObserveMode(false)
  }, [])

  // 更新取景框尺寸
  useEffect(() => {
    if (viewfinderRef.current) {
      const updateSize = () => {
        if (viewfinderRef.current) {
          setViewfinderSize({
            width: viewfinderRef.current.offsetWidth,
            height: viewfinderRef.current.offsetHeight,
          })
        }
      }
      updateSize()
      window.addEventListener('resize', updateSize)
      return () => window.removeEventListener('resize', updateSize)
    }
  }, [])

  // 启动相机
  const startCamera = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      // 先停止之前的流
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })

      setStream(mediaStream)

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
      }
    } catch (err) {
      console.error('Camera error:', err)
      setError('无法访问相机，请检查权限设置')
    } finally {
      setIsLoading(false)
    }
  }, [facingMode, stream])

  // 初始化相机
  useEffect(() => {
    startCamera()

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode])

  // 清理定时器
  useEffect(() => {
    return () => {
      if (filterNameTimeoutRef.current) {
        clearTimeout(filterNameTimeoutRef.current)
      }
      if (longPressTimeoutRef.current) {
        clearTimeout(longPressTimeoutRef.current)
      }
    }
  }, [])

  // 切换前后摄像头
  const switchCamera = useCallback(() => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
  }, [])

  // 拍照（带滤镜）
  const capturePhoto = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || isCapturing) return

    setIsCapturing(true)

    try {
      const video = videoRef.current
      const canvas = canvasRef.current
      const ctx = canvas.getContext('2d')

      if (!ctx) return

      // 设置 canvas 尺寸
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight

      // 应用滤镜（带强度）
      ctx.filter = currentFilterString

      // 绘制视频帧
      ctx.drawImage(video, 0, 0)

      // 重置滤镜
      ctx.filter = 'none'

      // 转换为 base64
      const base64 = canvas.toDataURL('image/jpeg', 0.9)

      // 获取当前时间
      const takenAt = new Date().toISOString().split('T')[0]

      onCapture({
        base64,
        takenAt,
      })
    } finally {
      setIsCapturing(false)
    }
  }, [isCapturing, onCapture, currentFilterString])

  // 长按开始 - 进入观察模式
  const handleShutterPressStart = useCallback(() => {
    isLongPressRef.current = false
    longPressTimeoutRef.current = setTimeout(() => {
      isLongPressRef.current = true
      setIsObserveMode(true)
    }, 500) // 500ms 触发长按
  }, [])

  // 长按结束
  const handleShutterPressEnd = useCallback(() => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current)
      longPressTimeoutRef.current = null
    }
    // 如果不是长按，执行拍照
    if (!isLongPressRef.current && !isObserveMode) {
      capturePhoto()
    }
  }, [isObserveMode, capturePhoto])

  // 提取 EXIF 元数据
  const extractMetadata = async (file: File) => {
    try {
      const exif = await exifr.parse(file, {
        pick: ['DateTimeOriginal', 'CreateDate', 'GPSLatitude', 'GPSLongitude'],
        gps: true,
      })

      let takenAt: string | undefined
      let latitude: number | undefined
      let longitude: number | undefined

      if (exif) {
        const dateTime = exif.DateTimeOriginal || exif.CreateDate
        if (dateTime instanceof Date) {
          takenAt = dateTime.toISOString().split('T')[0]
        }

        if (typeof exif.latitude === 'number' && typeof exif.longitude === 'number') {
          latitude = exif.latitude
          longitude = exif.longitude
        }
      }

      return { takenAt, latitude, longitude }
    } catch {
      return {}
    }
  }

  // 处理相册选择（带滤镜）
  const handleFileSelect = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return

      const file = files[0]
      if (!file.type.startsWith('image/')) return

      setIsCapturing(true)

      try {
        // 提取 EXIF
        const metadata = await extractMetadata(file)

        // 压缩图片
        const options = {
          maxSizeMB: 2,
          maxWidthOrHeight: 2048,
          useWebWorker: true,
          fileType: 'image/jpeg' as const,
        }

        const compressedFile = await imageCompression(file, options)

        // 如果有滤镜，应用滤镜
        if (currentFilterString !== 'none') {
          // 创建图片元素
          const img = new Image()
          const reader = new FileReader()

          reader.onload = (e) => {
            img.onload = () => {
              const canvas = document.createElement('canvas')
              const ctx = canvas.getContext('2d')
              if (!ctx) return

              canvas.width = img.width
              canvas.height = img.height
              ctx.filter = currentFilterString
              ctx.drawImage(img, 0, 0)
              ctx.filter = 'none'

              const base64 = canvas.toDataURL('image/jpeg', 0.9)
              onCapture({
                base64,
                ...metadata,
              })
            }
            img.src = e.target?.result as string
          }
          reader.readAsDataURL(compressedFile)
        } else {
          // 无滤镜，直接使用
          const reader = new FileReader()
          reader.onload = (e) => {
            const base64 = e.target?.result as string
            onCapture({
              base64,
              ...metadata,
            })
          }
          reader.readAsDataURL(compressedFile)
        }
      } catch (error) {
        console.error('Failed to process image:', error)
      } finally {
        setIsCapturing(false)
      }
    },
    [onCapture, currentFilterString]
  )

  // 选择特定滤镜
  const selectFilter = useCallback((index: number) => {
    setCurrentFilterIndex(index)
    setFilterIntensity(100) // 重置强度
    showFilterNameTemporarily()
  }, [showFilterNameTemporarily])

  return (
    <div className="fixed inset-0 bg-neutral-100 z-50 flex flex-col">
      {/* 隐藏的文件输入 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileSelect(e.target.files)}
      />

      {/* 隐藏的 canvas 用于拍照 */}
      <canvas ref={canvasRef} className="hidden" />

      {/* 主内容区域 */}
      <div className="flex-1 flex flex-col px-4 pt-safe">
        {/* 顶部标题栏 */}
        <div className="h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-primary" />
            <span className="font-semibold text-lg">CityLens</span>
          </div>
          <div className="flex items-center gap-1">
            {/* 构图辅助线切换 */}
            <button
              type="button"
              onClick={toggleGrid}
              className={cn(
                'p-2 rounded-full transition-colors',
                gridType !== 'none' ? 'bg-primary/10 text-primary' : 'hover:bg-neutral-200 text-neutral-600'
              )}
            >
              {gridType === 'golden' ? (
                <Circle className="w-5 h-5" />
              ) : (
                <Grid3X3 className="w-5 h-5" />
              )}
            </button>
            {/* 切换摄像头 */}
            <button
              type="button"
              onClick={switchCamera}
              className="p-2 rounded-full hover:bg-neutral-200 transition-colors"
              disabled={isLoading}
            >
              <SwitchCamera className="w-5 h-5 text-neutral-600" />
            </button>
          </div>
        </div>

        {/* 取景框区域 */}
        <div className="flex-1 flex items-center justify-center py-4">
          <div
            ref={viewfinderRef}
            className="relative w-full max-w-sm aspect-[3/4] bg-neutral-200 rounded-3xl overflow-hidden shadow-lg"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* 视频预览（带滤镜） */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ filter: currentFilterString }}
              className={cn(
                'absolute inset-0 w-full h-full object-cover transition-[filter] duration-300',
                isLoading && 'opacity-0'
              )}
              onLoadedData={() => setIsLoading(false)}
            />

            {/* 构图辅助线 */}
            {gridType === 'thirds' && <ThirdsGrid />}
            {gridType === 'golden' && <GoldenGrid />}

            {/* 取景框角落 */}
            <div className="absolute inset-4 pointer-events-none">
              <ViewfinderCorner position="tl" />
              <ViewfinderCorner position="tr" />
              <ViewfinderCorner position="bl" />
              <ViewfinderCorner position="br" />
            </div>

            {/* LIVE 指示器 + 网格类型 */}
            {!isLoading && !error && (
              <div className="absolute top-4 right-4 flex items-center gap-2">
                {gridType !== 'none' && (
                  <div className="px-2 py-1 rounded-full bg-black/40 backdrop-blur-sm">
                    <span className="text-xs font-medium text-white">
                      {gridType === 'thirds' ? '三分法' : '黄金分割'}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-sm">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-medium text-white">LIVE</span>
                </div>
              </div>
            )}

            {/* 滤镜名称显示 */}
            {showFilterName && !isLoading && !error && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-2 rounded-full bg-black/50 backdrop-blur-sm">
                <span className="text-white font-medium">{currentFilter.name}</span>
              </div>
            )}

            {/* 滑动提示 */}
            {!isLoading && !error && !showFilterName && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/30 backdrop-blur-sm">
                <span className="text-xs text-white/80">← 滑动切换滤镜 →</span>
              </div>
            )}

            {/* 加载状态 */}
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-neutral-200">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            )}

            {/* 错误提示 */}
            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-neutral-200 p-6">
                <div className="text-center">
                  <p className="text-neutral-600 text-sm mb-4">{error}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-primary text-white rounded-full text-sm font-medium"
                  >
                    从相册选择
                  </button>
                </div>
              </div>
            )}

            {/* 观察模式 */}
            <ObserveMode
              isActive={isObserveMode}
              videoElement={videoRef.current}
              onExit={exitObserveMode}
              width={viewfinderSize.width}
              height={viewfinderSize.height}
            />
          </div>
        </div>

        {/* 滤镜强度滑块 */}
        {currentFilter.id !== 'normal' && (
          <div className="px-4 pb-2">
            <div className="flex items-center gap-3">
              <span className="text-xs text-neutral-500 w-8">{filterIntensity}%</span>
              <Slider
                value={[filterIntensity]}
                onValueChange={(value) => setFilterIntensity(value[0])}
                min={0}
                max={100}
                step={1}
                className="flex-1"
              />
            </div>
          </div>
        )}

        {/* 滤镜选择器 */}
        <div className="py-3">
          <div className="flex justify-center gap-2 overflow-x-auto no-scrollbar">
            {FILTER_PRESETS.map((filter, index) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => selectFilter(index)}
                className={cn(
                  'flex flex-col items-center gap-1 px-3 py-2 rounded-xl transition-all',
                  currentFilterIndex === index
                    ? 'bg-primary/10'
                    : 'hover:bg-neutral-200'
                )}
              >
                <div
                  className={cn(
                    'w-12 h-12 rounded-full border-2 overflow-hidden',
                    currentFilterIndex === index
                      ? 'border-primary'
                      : 'border-neutral-200'
                  )}
                >
                  {/* 滤镜预览缩略图 */}
                  <div
                    className="w-full h-full bg-gradient-to-br from-neutral-300 to-neutral-400"
                    style={{ filter: buildFilterString(filter, 100) }}
                  />
                </div>
                <span
                  className={cn(
                    'text-xs',
                    currentFilterIndex === index
                      ? 'text-primary font-medium'
                      : 'text-neutral-500'
                  )}
                >
                  {filter.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 底部操作区 */}
      <div className="px-4 pb-safe">
        {/* 长按提示 */}
        {!isLoading && !error && !isObserveMode && (
          <div className="flex justify-center pb-2">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-200/80">
              <Eye className="w-3.5 h-3.5 text-neutral-500" />
              <span className="text-xs text-neutral-500">长按快门进入观察模式</span>
            </div>
          </div>
        )}
        <div className="flex items-center justify-center gap-6 py-6">
          {/* 相册按钮 */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'w-14 h-14 rounded-full bg-white border-2 border-neutral-200',
              'flex items-center justify-center',
              'shadow-sm hover:shadow transition-shadow',
              'disabled:opacity-50'
            )}
            disabled={isCapturing}
          >
            <ImagePlus className="w-6 h-6 text-neutral-600" />
          </button>

          {/* 拍照按钮 - 长按进入观察模式 */}
          <button
            type="button"
            onTouchStart={handleShutterPressStart}
            onTouchEnd={handleShutterPressEnd}
            onMouseDown={handleShutterPressStart}
            onMouseUp={handleShutterPressEnd}
            onMouseLeave={() => {
              // 鼠标移出时取消长按
              if (longPressTimeoutRef.current) {
                clearTimeout(longPressTimeoutRef.current)
                longPressTimeoutRef.current = null
              }
            }}
            disabled={isLoading || isCapturing || !!error || isObserveMode}
            className={cn(
              'w-20 h-20 rounded-full',
              'bg-primary shadow-lg',
              'flex items-center justify-center',
              'transition-all active:scale-95',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'select-none touch-none' // 防止文本选择和默认触摸行为
            )}
          >
            <div className="w-16 h-16 rounded-full border-4 border-white/30 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-white" />
            </div>
          </button>

          {/* 占位，保持居中 */}
          <div className="w-14 h-14" />
        </div>
      </div>
    </div>
  )
}
