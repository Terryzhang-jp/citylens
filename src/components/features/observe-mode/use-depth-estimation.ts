'use client'

import { useRef, useCallback, useState } from 'react'

interface DepthEstimationResult {
  depthMap: Float32Array
  width: number
  height: number
  minDepth: number
  maxDepth: number
}

interface UseDepthEstimationOptions {
  modelSize?: 'small' | 'base'
}

/**
 * 深度估计 Hook
 * 使用 Depth Anything V2 模型估计图像深度
 */
export function useDepthEstimation(options: UseDepthEstimationOptions = {}) {
  const { modelSize = 'small' } = options

  const pipelineRef = useRef<any>(null)
  const isLoadingRef = useRef(false)
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 加载模型
  const loadModel = useCallback(async () => {
    if (pipelineRef.current || isLoadingRef.current) return true

    isLoadingRef.current = true
    setError(null)

    try {
      // 动态导入 transformers.js
      const { pipeline, env } = await import('@xenova/transformers')

      // 配置
      env.allowLocalModels = false
      env.useBrowserCache = true

      // 选择模型
      const modelName = modelSize === 'small'
        ? 'Xenova/depth-anything-v2-small'
        : 'Xenova/depth-anything-v2-base'

      console.log(`[DepthEstimation] Loading model: ${modelName}`)

      // 创建 pipeline
      pipelineRef.current = await pipeline('depth-estimation', modelName)

      console.log('[DepthEstimation] Model loaded successfully')
      setIsReady(true)
      return true
    } catch (err) {
      console.error('[DepthEstimation] Failed to load model:', err)

      // 尝试使用 WASM 回退
      try {
        const { pipeline, env } = await import('@xenova/transformers')
        env.allowLocalModels = false
        env.useBrowserCache = true

        const modelName = 'Xenova/depth-anything-v2-small'
        pipelineRef.current = await pipeline('depth-estimation', modelName)

        console.log('[DepthEstimation] Model loaded with WASM fallback')
        setIsReady(true)
        return true
      } catch (fallbackErr) {
        setError('无法加载深度估计模型')
        return false
      }
    } finally {
      isLoadingRef.current = false
    }
  }, [modelSize])

  // 估计深度
  const estimateDepth = useCallback(async (
    imageSource: HTMLVideoElement | HTMLCanvasElement | ImageData,
    targetWidth = 256
  ): Promise<DepthEstimationResult | null> => {
    if (!pipelineRef.current) {
      const loaded = await loadModel()
      if (!loaded) return null
    }

    try {
      // 将输入转换为 canvas
      let canvas: HTMLCanvasElement
      let ctx: CanvasRenderingContext2D

      if (imageSource instanceof HTMLVideoElement) {
        const video = imageSource
        if (video.videoWidth === 0) return null

        const scale = targetWidth / video.videoWidth
        const w = targetWidth
        const h = Math.floor(video.videoHeight * scale)

        canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        ctx = canvas.getContext('2d')!
        ctx.drawImage(video, 0, 0, w, h)
      } else if (imageSource instanceof HTMLCanvasElement) {
        canvas = imageSource
        ctx = canvas.getContext('2d')!
      } else {
        // ImageData
        canvas = document.createElement('canvas')
        canvas.width = imageSource.width
        canvas.height = imageSource.height
        ctx = canvas.getContext('2d')!
        ctx.putImageData(imageSource, 0, 0)
      }

      // 运行深度估计
      const result = await pipelineRef.current(canvas.toDataURL())

      // 提取深度数据
      const depthData = result.predicted_depth || result.depth
      if (!depthData) {
        console.error('[DepthEstimation] No depth data in result')
        return null
      }

      // 获取深度图数据
      const depthMap = new Float32Array(depthData.data)
      const width = depthData.width || canvas.width
      const height = depthData.height || canvas.height

      // 计算深度范围
      let minDepth = Infinity
      let maxDepth = -Infinity
      for (let i = 0; i < depthMap.length; i++) {
        if (depthMap[i] < minDepth) minDepth = depthMap[i]
        if (depthMap[i] > maxDepth) maxDepth = depthMap[i]
      }

      return {
        depthMap,
        width,
        height,
        minDepth,
        maxDepth,
      }
    } catch (err) {
      console.error('[DepthEstimation] Estimation failed:', err)
      return null
    }
  }, [loadModel])

  // 从深度图获取指定位置的深度值（归一化到 0-1）
  // 返回值: 0=近, 1=远
  const getDepthAt = useCallback((
    result: DepthEstimationResult,
    x: number,
    y: number,
    srcWidth: number,
    srcHeight: number
  ): number => {
    // 将原始坐标映射到深度图坐标
    const dx = Math.floor((x / srcWidth) * result.width)
    const dy = Math.floor((y / srcHeight) * result.height)

    const idx = dy * result.width + dx
    if (idx < 0 || idx >= result.depthMap.length) return 0.5

    const depth = result.depthMap[idx]
    const range = result.maxDepth - result.minDepth
    if (range === 0) return 0.5

    // 归一化到 0-1
    const normalized = (depth - result.minDepth) / range

    // Depth Anything 输出的是视差图（disparity），数值越大表示越近
    // 我们需要反转它：0=近，1=远
    return 1 - normalized
  }, [])

  return {
    isReady,
    error,
    loadModel,
    estimateDepth,
    getDepthAt,
  }
}
