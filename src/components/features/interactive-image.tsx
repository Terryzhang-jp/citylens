'use client'

import { useState, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { DETAIL_COLORS, type CityDetail } from '@/types'

interface InteractiveImageProps {
  src: string
  details: CityDetail[]
  onDetailClick?: (detailId: number) => void
  className?: string
}

export function InteractiveImage({
  src,
  details,
  onDetailClick,
  className,
}: InteractiveImageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [hoveredId, setHoveredId] = useState<number | null>(null)

  // 监听图片加载完成，获取实际显示尺寸
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const img = containerRef.current.querySelector('img')
        if (img) {
          setImageSize({
            width: img.clientWidth,
            height: img.clientHeight,
          })
        }
      }
    }

    // 初始化和窗口大小变化时更新
    updateSize()
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [src])

  // 将 0-1000 的坐标转换为实际像素
  const convertCoords = (box: CityDetail['boundingBox']) => {
    if (!box || imageSize.width === 0) return null

    return {
      x: (box.xMin / 1000) * imageSize.width,
      y: (box.yMin / 1000) * imageSize.height,
      width: ((box.xMax - box.xMin) / 1000) * imageSize.width,
      height: ((box.yMax - box.yMin) / 1000) * imageSize.height,
    }
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {/* 原图 */}
      <img
        src={src}
        alt="街景分析"
        className="w-full h-auto object-contain"
        onLoad={() => {
          // 图片加载完成后更新尺寸
          if (containerRef.current) {
            const img = containerRef.current.querySelector('img')
            if (img) {
              setImageSize({
                width: img.clientWidth,
                height: img.clientHeight,
              })
            }
          }
        }}
      />

      {/* SVG 叠加层 */}
      {imageSize.width > 0 && (
        <svg
          className="absolute top-0 left-0 w-full h-full pointer-events-none"
          viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
          preserveAspectRatio="none"
        >
          {details.map((detail, index) => {
            const coords = convertCoords(detail.boundingBox)
            if (!coords) return null

            const color = DETAIL_COLORS[index % DETAIL_COLORS.length]
            const isHovered = hoveredId === detail.id

            return (
              <g key={detail.id}>
                {/* 可点击区域 */}
                <rect
                  x={coords.x}
                  y={coords.y}
                  width={coords.width}
                  height={coords.height}
                  fill={isHovered ? `${color.hex}40` : `${color.hex}20`}
                  stroke={color.hex}
                  strokeWidth={isHovered ? 3 : 2}
                  rx={4}
                  className="pointer-events-auto cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setHoveredId(detail.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onDetailClick?.(detail.id)}
                />

                {/* 标签 - 如果顶部空间不足则放在框内 */}
                {(() => {
                  const labelOnTop = coords.y > 28
                  const labelY = labelOnTop ? coords.y - 24 : coords.y + 4
                  const textY = labelOnTop ? coords.y - 8 : coords.y + 18

                  return (
                    <g
                      className="pointer-events-auto cursor-pointer"
                      onMouseEnter={() => setHoveredId(detail.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => onDetailClick?.(detail.id)}
                    >
                      {/* 标签背景 */}
                      <rect
                        x={coords.x}
                        y={labelY}
                        width={Math.min(coords.width, 150)}
                        height={22}
                        fill={color.hex}
                        rx={4}
                      />
                      {/* 标签文字 */}
                      <text
                        x={coords.x + 6}
                        y={textY}
                        fill="white"
                        fontSize={12}
                        fontWeight={500}
                      >
                        {index + 1}. {detail.name.length > 10 ? detail.name.slice(0, 10) + '...' : detail.name}
                      </text>
                    </g>
                  )
                })()}
              </g>
            )
          })}
        </svg>
      )}

      {/* 提示文字 */}
      <div className="absolute bottom-2 left-2 px-2 py-1 bg-black/50 rounded text-white text-xs backdrop-blur-sm">
        点击区域查看详情
      </div>
    </div>
  )
}
