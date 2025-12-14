'use client'

import { useEffect, useState, useCallback } from 'react'
import { X, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useGyroscope, requestGyroscopePermission } from './use-gyroscope'
import { PointCloud } from './point-cloud'
import { PointCloudPreview } from './point-cloud-preview'
import { PointCloudProvider, usePointCloudStore } from './point-cloud-store'

interface ObserveModeProps {
  /** 是否激活观察模式 */
  isActive: boolean
  /** 视频元素（相机预览） */
  videoElement: HTMLVideoElement | null
  /** 关闭观察模式的回调 */
  onExit: () => void
  /** 容器宽度 */
  width: number
  /** 容器高度 */
  height: number
}

/**
 * 观察模式内部组件
 */
type ObserveState = 'idle' | 'recording' | 'preview'

function ObserveModeInner({
  isActive,
  videoElement,
  onExit,
  width,
  height,
}: ObserveModeProps) {
  const [isEntering, setIsEntering] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [needsPermission, setNeedsPermission] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  // 观察状态：idle（等待开始）、recording（录制中）、preview（预览）
  const [observeState, setObserveState] = useState<ObserveState>('idle')

  // 点云存储
  const { hasData, clearPoints } = usePointCloudStore()

  // 陀螺仪数据
  const gyroData = useGyroscope({
    enabled: isVisible && !showPreview,
    sensitivity: 1.2,
    smoothing: 0.12,
  })

  // 进入动画
  useEffect(() => {
    if (isActive) {
      setIsEntering(true)
      // 短暂延迟后显示点云，创造过渡效果
      const timer = setTimeout(() => {
        setIsVisible(true)
        setIsEntering(false)
      }, 300)
      return () => clearTimeout(timer)
    } else {
      setIsVisible(false)
      setIsEntering(false)
    }
  }, [isActive])

  // 检查陀螺仪权限
  useEffect(() => {
    if (isActive && gyroData.isAvailable && !gyroData.hasPermission) {
      setNeedsPermission(true)
    } else {
      setNeedsPermission(false)
    }
  }, [isActive, gyroData.isAvailable, gyroData.hasPermission])

  // 请求权限
  const handleRequestPermission = useCallback(async () => {
    const granted = await requestGyroscopePermission()
    if (granted) {
      setNeedsPermission(false)
    }
  }, [])

  // 开始录制
  const handleStartRecording = useCallback(() => {
    clearPoints()
    setObserveState('recording')
  }, [clearPoints])

  // 结束录制，进入预览
  const handleStopRecording = useCallback(() => {
    if (hasData) {
      setObserveState('preview')
      setShowPreview(true)
    }
  }, [hasData])

  // 显示3D预览
  const handleShowPreview = useCallback(() => {
    if (hasData) {
      setObserveState('preview')
      setShowPreview(true)
    }
  }, [hasData])

  // 关闭预览，回到录制状态
  const handleClosePreview = useCallback(() => {
    setShowPreview(false)
    setObserveState('recording')
  }, [])

  // 直接退出
  const handleExit = useCallback(() => {
    setShowPreview(false)
    setObserveState('idle')
    onExit()
  }, [onExit])

  // 点击背景
  const handleBackgroundClick = useCallback(() => {
    // 录制中点击背景不做任何事
    if (observeState === 'recording') return
    // 空闲状态点击退出
    if (observeState === 'idle') {
      onExit()
    }
  }, [observeState, onExit])

  if (!isActive && !isEntering) return null

  return (
    <>
      <div
        className={cn(
          'absolute inset-0 z-20 bg-black transition-opacity duration-300',
          isEntering ? 'opacity-100' : isVisible ? 'opacity-100' : 'opacity-0'
        )}
        onClick={handleBackgroundClick}
      >
        {/* 点云渲染 - 只在录制状态显示 */}
        {isVisible && videoElement && !showPreview && observeState === 'recording' && (
          <PointCloud
            videoElement={videoElement}
            isActive={isVisible && !showPreview && observeState === 'recording'}
            gyroOffset={{ deltaX: gyroData.deltaX, deltaY: gyroData.deltaY }}
            absoluteOrientation={gyroData.absoluteOrientation}
            width={width}
            height={height}
            enableAccumulation={true}
            enableDepthEstimation={true}
          />
        )}

      {/* 进入动画 - 散点效果 */}
      {isEntering && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-32 h-32">
            {/* 散开的点动画 */}
            {Array.from({ length: 20 }).map((_, i) => (
              <div
                key={i}
                className="absolute w-1 h-1 bg-white rounded-full animate-ping"
                style={{
                  left: `${50 + Math.cos((i * Math.PI * 2) / 20) * 40}%`,
                  top: `${50 + Math.sin((i * Math.PI * 2) / 20) * 40}%`,
                  animationDelay: `${i * 50}ms`,
                  animationDuration: '1s',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* 顶部指示器 */}
      {isVisible && (
        <div className="absolute top-4 left-0 right-0 flex justify-center pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm">
            <Eye className="w-4 h-4 text-white" />
            <span className="text-sm text-white font-medium">观察模式</span>
          </div>
        </div>
      )}

      {/* 陀螺仪数据显示（调试用，生产环境可移除） */}
      {isVisible && gyroData.hasPermission && (
        <div className="absolute bottom-20 left-4 text-xs text-white/50 pointer-events-none">
          <div>X: {gyroData.deltaX.toFixed(2)}</div>
          <div>Y: {gyroData.deltaY.toFixed(2)}</div>
        </div>
      )}

      {/* 开始录制按钮 - 空闲状态显示 */}
      {isVisible && !showPreview && observeState === 'idle' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                handleStartRecording()
              }}
              className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-md border-4 border-white/60 flex items-center justify-center hover:bg-white/30 transition-all active:scale-95"
            >
              <div className="w-8 h-8 rounded-full bg-red-500" />
            </button>
            <p className="mt-4 text-white/70 text-sm">点击开始录制</p>
            <p className="mt-1 text-white/50 text-xs">转动手机收集3D空间</p>
          </div>
        </div>
      )}

      {/* 结束录制按钮 - 录制状态显示 */}
      {isVisible && !showPreview && observeState === 'recording' && (
        <div className="absolute bottom-8 left-0 right-0 flex justify-center z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleStopRecording()
            }}
            className="px-6 py-3 rounded-full backdrop-blur-sm flex items-center gap-2 transition-all bg-white/20 text-white hover:bg-white/30 active:scale-95"
          >
            <div className="w-4 h-4 rounded bg-red-500" />
            <span className="text-sm font-medium">结束录制</span>
          </button>
        </div>
      )}

      {/* 顶部按钮组 */}
      {isVisible && !showPreview && (
        <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-30">
          {/* 左侧：录制状态指示 */}
          {observeState === 'recording' && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/20 backdrop-blur-sm">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-xs text-white/80">录制中</span>
            </div>
          )}
          {observeState === 'idle' && <div />}

          {/* 右侧：退出按钮 */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleExit()
            }}
            className="p-2 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* 权限请求提示 */}
      {needsPermission && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-40">
          <div className="bg-neutral-900 rounded-2xl p-6 mx-4 max-w-sm text-center">
            <Eye className="w-12 h-12 text-white mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">
              需要设备方向权限
            </h3>
            <p className="text-sm text-neutral-400 mb-4">
              观察模式需要访问陀螺仪以实现视差效果
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onExit}
                className="flex-1 px-4 py-2 rounded-lg bg-neutral-700 text-white text-sm"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleRequestPermission}
                className="flex-1 px-4 py-2 rounded-lg bg-white text-black text-sm font-medium"
              >
                允许
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 无陀螺仪时的提示 */}
      {isVisible && !gyroData.isAvailable && !showPreview && (
        <div className="absolute bottom-20 left-0 right-0 flex justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-full bg-amber-500/20 backdrop-blur-sm">
            <span className="text-xs text-amber-200">
              设备不支持陀螺仪，视差效果不可用
            </span>
          </div>
        </div>
      )}
    </div>

      {/* 3D 点云预览 */}
      <PointCloudPreview
        isOpen={showPreview}
        onClose={handleClosePreview}
        width={width}
        height={height}
      />
    </>
  )
}

/**
 * 观察模式组件
 * 将相机画面转换为带视差效果的点云视图
 */
export function ObserveMode(props: ObserveModeProps) {
  return (
    <PointCloudProvider>
      <ObserveModeInner {...props} />
    </PointCloudProvider>
  )
}

export { useGyroscope, requestGyroscopePermission } from './use-gyroscope'
