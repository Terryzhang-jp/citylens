'use client'

import { createContext, useContext, useRef, useCallback, useState, ReactNode } from 'react'

export interface AccumulatedPoint {
  x: number
  y: number
  z: number
  r: number
  g: number
  b: number
  size: number
}

interface PointCloudStore {
  /** 累积的点云数据 */
  points: AccumulatedPoint[]
  /** 是否有数据可供预览 */
  hasData: boolean
  /** 添加一批点 */
  addPoints: (newPoints: AccumulatedPoint[]) => void
  /** 清空点云 */
  clearPoints: () => void
  /** 获取所有点 */
  getPoints: () => AccumulatedPoint[]
}

const PointCloudContext = createContext<PointCloudStore | null>(null)

const MAX_ACCUMULATED_POINTS = 80000

export function PointCloudProvider({ children }: { children: ReactNode }) {
  const pointsRef = useRef<AccumulatedPoint[]>([])
  const [hasData, setHasData] = useState(false)

  const addPoints = useCallback((newPoints: AccumulatedPoint[]) => {
    const current = pointsRef.current

    // 如果已经达到上限，随机替换一些旧点
    if (current.length + newPoints.length > MAX_ACCUMULATED_POINTS) {
      // 保留一些旧点，加入新点
      const keepCount = MAX_ACCUMULATED_POINTS - newPoints.length
      if (keepCount > 0) {
        // 随机采样保留
        const step = Math.ceil(current.length / keepCount)
        const kept: AccumulatedPoint[] = []
        for (let i = 0; i < current.length && kept.length < keepCount; i += step) {
          kept.push(current[i])
        }
        pointsRef.current = [...kept, ...newPoints]
      } else {
        // 新点太多，只保留新点的一部分
        pointsRef.current = newPoints.slice(-MAX_ACCUMULATED_POINTS)
      }
    } else {
      pointsRef.current = [...current, ...newPoints]
    }

    if (!hasData && pointsRef.current.length > 0) {
      setHasData(true)
    }
  }, [hasData])

  const clearPoints = useCallback(() => {
    pointsRef.current = []
    setHasData(false)
  }, [])

  const getPoints = useCallback(() => {
    return pointsRef.current
  }, [])

  return (
    <PointCloudContext.Provider
      value={{
        points: pointsRef.current,
        hasData,
        addPoints,
        clearPoints,
        getPoints,
      }}
    >
      {children}
    </PointCloudContext.Provider>
  )
}

export function usePointCloudStore(): PointCloudStore {
  const context = useContext(PointCloudContext)
  if (!context) {
    throw new Error('usePointCloudStore must be used within PointCloudProvider')
  }
  return context
}
