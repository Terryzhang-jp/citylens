'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

interface StepDetectionData {
  /** 总步数 */
  stepCount: number
  /** 估计的总位移（米） */
  totalDistance: number
  /** 当前移动方向（弧度，基于陀螺仪） */
  heading: number
  /** X轴位移（米） */
  displacementX: number
  /** Y轴位移（米）*/
  displacementY: number
  /** 是否正在移动 */
  isMoving: boolean
  /** 是否可用 */
  isAvailable: boolean
}

interface UseStepDetectionOptions {
  /** 是否启用 */
  enabled?: boolean
  /** 步长（米），默认0.65 */
  stepLength?: number
  /** 加速度阈值，用于检测步伐 */
  accelerationThreshold?: number
  /** 步伐间隔最小时间（毫秒） */
  minStepInterval?: number
}

/**
 * 步数检测 Hook (PDR - Pedestrian Dead Reckoning)
 * 使用加速度计检测步数，结合方向估计位移
 */
export function useStepDetection(options: UseStepDetectionOptions = {}): StepDetectionData {
  const {
    enabled = true,
    stepLength = 0.65, // 平均步长
    accelerationThreshold = 1.2, // 加速度阈值 (m/s²)
    minStepInterval = 300, // 最小步伐间隔 (ms)
  } = options

  const [data, setData] = useState<StepDetectionData>({
    stepCount: 0,
    totalDistance: 0,
    heading: 0,
    displacementX: 0,
    displacementY: 0,
    isMoving: false,
    isAvailable: false,
  })

  // 内部状态
  const stateRef = useRef({
    stepCount: 0,
    totalDistance: 0,
    heading: 0,
    displacementX: 0,
    displacementY: 0,
    lastStepTime: 0,
    lastAccelMagnitude: 0,
    isRising: false,
    movingTimeout: null as NodeJS.Timeout | null,
    isMoving: false,
    // 低通滤波
    filteredAccel: { x: 0, y: 0, z: 0 },
  })

  // 重置
  const reset = useCallback(() => {
    stateRef.current = {
      stepCount: 0,
      totalDistance: 0,
      heading: 0,
      displacementX: 0,
      displacementY: 0,
      lastStepTime: 0,
      lastAccelMagnitude: 0,
      isRising: false,
      movingTimeout: null,
      isMoving: false,
      filteredAccel: { x: 0, y: 0, z: 0 },
    }
    setData({
      stepCount: 0,
      totalDistance: 0,
      heading: 0,
      displacementX: 0,
      displacementY: 0,
      isMoving: false,
      isAvailable: false,
    })
  }, [])

  useEffect(() => {
    if (!enabled) {
      reset()
      return
    }

    // 检查是否支持
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setData(prev => ({ ...prev, isAvailable: false }))
      return
    }

    let mounted = true

    // 处理加速度数据
    const handleMotion = (event: DeviceMotionEvent) => {
      if (!mounted) return

      const accel = event.accelerationIncludingGravity
      if (!accel || accel.x === null || accel.y === null || accel.z === null) return

      const state = stateRef.current
      const now = Date.now()

      // 低通滤波（平滑加速度数据）
      const alpha = 0.8
      state.filteredAccel.x = alpha * state.filteredAccel.x + (1 - alpha) * accel.x
      state.filteredAccel.y = alpha * state.filteredAccel.y + (1 - alpha) * accel.y
      state.filteredAccel.z = alpha * state.filteredAccel.z + (1 - alpha) * accel.z

      // 计算加速度幅度（去除重力基准约9.8）
      const magnitude = Math.sqrt(
        state.filteredAccel.x ** 2 +
        state.filteredAccel.y ** 2 +
        state.filteredAccel.z ** 2
      )

      // 相对于重力的变化
      const accelChange = Math.abs(magnitude - 9.8)

      // 峰值检测算法
      const timeSinceLastStep = now - state.lastStepTime

      if (accelChange > state.lastAccelMagnitude) {
        // 加速度上升
        state.isRising = true
      } else if (state.isRising && accelChange < state.lastAccelMagnitude) {
        // 检测到峰值（从上升转为下降）
        state.isRising = false

        // 检查是否满足步伐条件
        if (
          state.lastAccelMagnitude > accelerationThreshold &&
          timeSinceLastStep > minStepInterval
        ) {
          // 检测到一步
          state.stepCount++
          state.totalDistance += stepLength
          state.lastStepTime = now

          // 更新位移（基于当前方向）
          state.displacementX += Math.sin(state.heading) * stepLength
          state.displacementY += Math.cos(state.heading) * stepLength

          // 标记为移动中
          state.isMoving = true
          if (state.movingTimeout) {
            clearTimeout(state.movingTimeout)
          }
          state.movingTimeout = setTimeout(() => {
            state.isMoving = false
            updateState()
          }, 1000)

          updateState()
        }
      }

      state.lastAccelMagnitude = accelChange
    }

    // 处理方向数据
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (!mounted) return

      const alpha = event.alpha
      if (alpha !== null) {
        // 将角度转换为弧度
        stateRef.current.heading = (alpha * Math.PI) / 180
      }
    }

    // 更新React状态
    const updateState = () => {
      const state = stateRef.current
      setData({
        stepCount: state.stepCount,
        totalDistance: state.totalDistance,
        heading: state.heading,
        displacementX: state.displacementX,
        displacementY: state.displacementY,
        isMoving: state.isMoving,
        isAvailable: true,
      })
    }

    // 请求权限（iOS）
    const requestPermission = async () => {
      if (
        typeof DeviceMotionEvent !== 'undefined' &&
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof (DeviceMotionEvent as any).requestPermission === 'function'
      ) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const permission = await (DeviceMotionEvent as any).requestPermission()
          return permission === 'granted'
        } catch {
          return false
        }
      }
      return true
    }

    const init = async () => {
      const hasPermission = await requestPermission()
      if (!hasPermission || !mounted) return

      window.addEventListener('devicemotion', handleMotion)
      window.addEventListener('deviceorientation', handleOrientation)

      setData(prev => ({ ...prev, isAvailable: true }))
    }

    init()

    return () => {
      mounted = false
      window.removeEventListener('devicemotion', handleMotion)
      window.removeEventListener('deviceorientation', handleOrientation)
      if (stateRef.current.movingTimeout) {
        clearTimeout(stateRef.current.movingTimeout)
      }
    }
  }, [enabled, stepLength, accelerationThreshold, minStepInterval, reset])

  return data
}
