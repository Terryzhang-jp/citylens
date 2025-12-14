'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

interface GyroscopeData {
  /** 设备方向 alpha (0-360) - 绕 z 轴旋转（指南针方向） */
  alpha: number
  /** 设备方向 beta (-180 to 180) - 绕 x 轴旋转 */
  beta: number
  /** 设备方向 gamma (-90 to 90) - 绕 y 轴旋转 */
  gamma: number
  /** 归一化的 X 偏移 (-1 to 1)，用于视差效果 */
  deltaX: number
  /** 归一化的 Y 偏移 (-1 to 1)，用于视差效果 */
  deltaY: number
  /** 绝对朝向（弧度），用于点云累积 */
  absoluteOrientation: {
    alpha: number  // 弧度
    beta: number   // 弧度
    gamma: number  // 弧度
  }
  /** 陀螺仪是否可用 */
  isAvailable: boolean
  /** 是否已获得权限 */
  hasPermission: boolean
}

interface UseGyroscopeOptions {
  /** 是否启用陀螺仪监听 */
  enabled?: boolean
  /** 灵敏度系数 (默认 1.0) */
  sensitivity?: number
  /** 平滑系数 (0-1, 默认 0.1, 值越小越平滑) */
  smoothing?: number
}

/**
 * 陀螺仪 Hook
 * 用于获取设备方向数据，实现点云视差效果
 */
export function useGyroscope(options: UseGyroscopeOptions = {}): GyroscopeData {
  const { enabled = true, sensitivity = 1.0, smoothing = 0.15 } = options

  const [data, setData] = useState<GyroscopeData>({
    alpha: 0,
    beta: 0,
    gamma: 0,
    deltaX: 0,
    deltaY: 0,
    absoluteOrientation: { alpha: 0, beta: 0, gamma: 0 },
    isAvailable: false,
    hasPermission: false,
  })

  // 用于平滑处理的 ref
  const smoothedRef = useRef({ deltaX: 0, deltaY: 0 })
  // 初始方向 ref（用于计算相对偏移）
  const initialRef = useRef<{ beta: number; gamma: number } | null>(null)

  // 请求陀螺仪权限（iOS 13+ 需要）
  const requestPermission = useCallback(async (): Promise<boolean> => {
    // 检查是否是 iOS 并需要权限请求
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      typeof (DeviceOrientationEvent as any).requestPermission === 'function'
    ) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const permission = await (DeviceOrientationEvent as any).requestPermission()
        return permission === 'granted'
      } catch {
        return false
      }
    }
    // 非 iOS 设备或旧版本，假设有权限
    return true
  }, [])

  // 处理设备方向变化
  const handleOrientation = useCallback(
    (event: DeviceOrientationEvent) => {
      const alpha = event.alpha ?? 0
      const beta = event.beta ?? 0
      const gamma = event.gamma ?? 0

      // 记录初始方向
      if (initialRef.current === null) {
        initialRef.current = { beta, gamma }
      }

      // 计算相对于初始位置的偏移
      const relativeBeta = beta - initialRef.current.beta
      const relativeGamma = gamma - initialRef.current.gamma

      // 归一化到 -1 到 1 范围
      // gamma 范围是 -90 到 90，所以除以 45 并限制在 -1 到 1
      // beta 范围是 -180 到 180，手机直立时约为 90，我们取 ±30 度的范围
      const rawDeltaX = Math.max(-1, Math.min(1, (relativeGamma / 30) * sensitivity))
      const rawDeltaY = Math.max(-1, Math.min(1, (relativeBeta / 30) * sensitivity))

      // 应用平滑处理
      smoothedRef.current.deltaX += (rawDeltaX - smoothedRef.current.deltaX) * smoothing
      smoothedRef.current.deltaY += (rawDeltaY - smoothedRef.current.deltaY) * smoothing

      // 转换为弧度（用于旋转矩阵）
      const DEG_TO_RAD = Math.PI / 180

      setData({
        alpha,
        beta,
        gamma,
        deltaX: smoothedRef.current.deltaX,
        deltaY: smoothedRef.current.deltaY,
        absoluteOrientation: {
          alpha: alpha * DEG_TO_RAD,
          beta: beta * DEG_TO_RAD,
          gamma: gamma * DEG_TO_RAD,
        },
        isAvailable: true,
        hasPermission: true,
      })
    },
    [sensitivity, smoothing]
  )

  // 重置初始方向
  const resetOrientation = useCallback(() => {
    initialRef.current = null
    smoothedRef.current = { deltaX: 0, deltaY: 0 }
  }, [])

  useEffect(() => {
    if (!enabled) {
      resetOrientation()
      return
    }

    // 检查是否支持设备方向事件
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setData((prev) => ({ ...prev, isAvailable: false }))
      return
    }

    let mounted = true

    const initGyroscope = async () => {
      const hasPermission = await requestPermission()

      if (!mounted) return

      if (hasPermission) {
        window.addEventListener('deviceorientation', handleOrientation)
        setData((prev) => ({ ...prev, isAvailable: true, hasPermission: true }))
      } else {
        setData((prev) => ({ ...prev, isAvailable: true, hasPermission: false }))
      }
    }

    initGyroscope()

    return () => {
      mounted = false
      window.removeEventListener('deviceorientation', handleOrientation)
      resetOrientation()
    }
  }, [enabled, handleOrientation, requestPermission, resetOrientation])

  return data
}

/**
 * 请求陀螺仪权限
 * 在用户交互中调用此函数以请求 iOS 设备的陀螺仪权限
 */
export async function requestGyroscopePermission(): Promise<boolean> {
  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    typeof (DeviceOrientationEvent as any).requestPermission === 'function'
  ) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const permission = await (DeviceOrientationEvent as any).requestPermission()
      return permission === 'granted'
    } catch {
      return false
    }
  }
  return true
}
