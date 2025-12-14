'use client'

import { useRef, useEffect, useState } from 'react'
import * as THREE from 'three'
import { usePointCloudStore, AccumulatedPoint } from './point-cloud-store'
import { useDepthEstimation } from './use-depth-estimation'

interface PointCloudProps {
  videoElement: HTMLVideoElement | null
  isActive: boolean
  gyroOffset: { deltaX: number; deltaY: number }
  absoluteOrientation: { alpha: number; beta: number; gamma: number }
  width: number
  height: number
  enableAccumulation?: boolean
  enableDepthEstimation?: boolean
}

/**
 * 点云组件 - 基于深度估计的3D重建
 *
 * 技术原理：
 * 1. 使用 Depth Anything V2 获取单目深度图
 * 2. 透视反投影：(u,v,depth) → 3D点（相机坐标系）
 *    - x = (u - cx) * depth / focal_length
 *    - y = -(v - cy) * depth / focal_length
 *    - z = depth
 * 3. 设备旋转：用陀螺仪将点从相机坐标系转到世界坐标系
 * 4. 密集采样：均匀网格采样，不是边缘检测
 */
export function PointCloud({
  videoElement,
  isActive,
  gyroOffset,
  absoluteOrientation,
  width,
  height,
  enableAccumulation = true,
  enableDepthEstimation = true,
}: PointCloudProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pointsRef = useRef<THREE.Points | null>(null)
  const frameIdRef = useRef<number>(0)

  const [status, setStatus] = useState('初始化...')
  const [depthStatus, setDepthStatus] = useState<'loading' | 'ready' | 'error' | 'hidden'>('loading')

  // 深度模型就绪后3秒隐藏提示
  useEffect(() => {
    if (depthStatus === 'ready') {
      const timer = setTimeout(() => {
        setDepthStatus('hidden')
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [depthStatus])

  // 点云累积存储
  const { addPoints, clearPoints } = usePointCloudStore()

  // 深度估计
  const { estimateDepth, loadModel } = useDepthEstimation()

  // Refs for current values
  const gyroRef = useRef(gyroOffset)
  gyroRef.current = gyroOffset

  const orientationRef = useRef(absoluteOrientation)
  orientationRef.current = absoluteOrientation

  // 累积相关状态
  const accumulationCountRef = useRef(0)
  const depthResultRef = useRef<{
    depthMap: Float32Array
    width: number
    height: number
    minDepth: number
    maxDepth: number
  } | null>(null)
  const lastDepthTimeRef = useRef(0)
  const lastAccumOrientationRef = useRef({ alpha: 0, beta: 0 })
  const lastAccumTimeRef = useRef(0)

  useEffect(() => {
    if (!isActive || !containerRef.current) {
      setStatus('未激活')
      return
    }

    if (!videoElement) {
      setStatus('无视频')
      return
    }

    // 初始化
    if (enableAccumulation) {
      clearPoints()
      accumulationCountRef.current = 0
      depthResultRef.current = null
      lastDepthTimeRef.current = 0
    }

    // 预加载深度模型
    if (enableDepthEstimation) {
      setDepthStatus('loading')
      loadModel().then((success) => {
        if (success) {
          console.log('[PointCloud] Depth model ready')
          setDepthStatus('ready')
        } else {
          console.log('[PointCloud] Depth model failed')
          setDepthStatus('error')
        }
      }).catch(() => {
        setDepthStatus('error')
      })
    }

    setStatus('初始化...')

    // Three.js 场景
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x000000)

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000)
    camera.position.z = 80

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)

    // Canvas for video capture
    const canvas = document.createElement('canvas')

    // 点云几何体 - 预分配缓冲区
    const MAX_POINTS = 20000
    const positionArray = new Float32Array(MAX_POINTS * 3)
    const colorArray = new Float32Array(MAX_POINTS * 3)
    const sizeArray = new Float32Array(MAX_POINTS)

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positionArray, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3))
    geometry.setAttribute('size', new THREE.BufferAttribute(sizeArray, 1))

    // 着色器材质
    const material = new THREE.ShaderMaterial({
      uniforms: {
        pointTexture: { value: createPointTexture() },
      },
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (80.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D pointTexture;
        varying vec3 vColor;
        void main() {
          vec4 texColor = texture2D(pointTexture, gl_PointCoord);
          if (texColor.a < 0.1) discard;
          gl_FragColor = vec4(vColor, texColor.a * 0.85);
        }
      `,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    const points = new THREE.Points(geometry, material)
    scene.add(points)
    pointsRef.current = points

    // 创建点纹理
    function createPointTexture(): THREE.Texture {
      const size = 64
      const canvas2d = document.createElement('canvas')
      canvas2d.width = size
      canvas2d.height = size
      const ctx = canvas2d.getContext('2d')!

      const gradient = ctx.createRadialGradient(
        size / 2, size / 2, 0,
        size / 2, size / 2, size / 2
      )
      gradient.addColorStop(0, 'rgba(255,255,255,1)')
      gradient.addColorStop(0.3, 'rgba(255,255,255,0.8)')
      gradient.addColorStop(0.6, 'rgba(255,255,255,0.3)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')

      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, size, size)

      const texture = new THREE.CanvasTexture(canvas2d)
      texture.needsUpdate = true
      return texture
    }

    /**
     * 透视反投影：将像素坐标+深度转换为3D点（相机坐标系）
     *
     * @param u - 像素x坐标 (0 to imageWidth)
     * @param v - 像素y坐标 (0 to imageHeight)
     * @param depth - 归一化深度 (0=近, 1=远)
     * @param imageWidth - 图像宽度
     * @param imageHeight - 图像高度
     * @returns 相机坐标系中的3D点
     */
    function unprojectToCamera(
      u: number,
      v: number,
      depth: number,
      imageWidth: number,
      imageHeight: number
    ): { x: number; y: number; z: number } {
      // 将归一化深度映射到实际距离
      // 使用更大的深度范围和指数映射，让深度差异更明显
      const minDist = 2
      const maxDist = 300

      // 使用指数映射：近处的物体深度差异更大
      // depth=0 → minDist, depth=1 → maxDist
      // 指数函数: z = minDist * (maxDist/minDist)^depth
      const z = minDist * Math.pow(maxDist / minDist, depth)

      // 相机内参（假设手机相机 FOV 约 60-70度）
      const fovY = 65 * Math.PI / 180
      const fy = imageHeight / (2 * Math.tan(fovY / 2))
      const fx = fy // 假设正方形像素

      // 主点（图像中心）
      const cx = imageWidth / 2
      const cy = imageHeight / 2

      // 透视反投影公式
      const x = (u - cx) * z / fx
      const y = -(v - cy) * z / fy // y轴反转（图像y向下，3D y向上）

      return { x, y, z }
    }

    /**
     * 应用设备旋转，将相机坐标系的点转换到世界坐标系
     *
     * DeviceOrientation:
     * - alpha: 绕z轴旋转 (0-360°)，指南针方向
     * - beta: 绕x轴旋转 (-180 to 180°)，手机前后倾斜
     * - gamma: 绕y轴旋转 (-90 to 90°)，手机左右倾斜
     */
    function cameraToWorld(
      point: { x: number; y: number; z: number },
      orientation: { alpha: number; beta: number; gamma: number }
    ): { x: number; y: number; z: number } {
      const { x, y, z } = point
      const { alpha, beta, gamma } = orientation

      // 当手机竖直向前时，beta ≈ 90° (π/2 弧度)
      // 我们需要补偿这个默认姿态

      // 绕X轴旋转 (beta)
      // 减去 π/2 因为竖直时 beta=90°
      const bx = beta - Math.PI / 2
      const cosBx = Math.cos(bx)
      const sinBx = Math.sin(bx)

      const y1 = y * cosBx - z * sinBx
      const z1 = y * sinBx + z * cosBx
      const x1 = x

      // 绕Y轴旋转 (gamma)
      const cosGy = Math.cos(gamma)
      const sinGy = Math.sin(gamma)

      const x2 = x1 * cosGy + z1 * sinGy
      const z2 = -x1 * sinGy + z1 * cosGy
      const y2 = y1

      // 绕Z轴旋转 (alpha) - 方位角
      const cosAz = Math.cos(alpha)
      const sinAz = Math.sin(alpha)

      const x3 = x2 * cosAz - y2 * sinAz
      const y3 = x2 * sinAz + y2 * cosAz
      const z3 = z2

      return { x: x3, y: y3, z: z3 }
    }

    // 渲染循环
    let frameCount = 0
    const animate = () => {
      frameCount++

      // 每 5 帧更新一次
      if (frameCount % 5 === 0) {
        updatePointCloud()
      }

      // 相机跟随陀螺仪
      const gyro = gyroRef.current
      camera.position.x += (gyro.deltaX * 20 - camera.position.x) * 0.1
      camera.position.y += (gyro.deltaY * 20 - camera.position.y) * 0.1
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)
      frameIdRef.current = requestAnimationFrame(animate)
    }

    // 更新点云
    const updatePointCloud = () => {
      if (!videoElement || videoElement.videoWidth === 0) return

      const vw = videoElement.videoWidth
      const vh = videoElement.videoHeight

      // 降采样
      const scale = 0.4
      const sw = Math.floor(vw * scale)
      const sh = Math.floor(vh * scale)

      canvas.width = sw
      canvas.height = sh
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.drawImage(videoElement, 0, 0, sw, sh)

      let imageData: ImageData
      try {
        imageData = ctx.getImageData(0, 0, sw, sh)
      } catch {
        setStatus('无法读取视频')
        return
      }

      const pixels = imageData.data
      const now = Date.now()

      // 更新深度估计（每500ms）
      if (enableDepthEstimation && (now - lastDepthTimeRef.current > 500 || !depthResultRef.current)) {
        lastDepthTimeRef.current = now
        estimateDepth(videoElement, 192).then((result) => {
          if (result) {
            depthResultRef.current = result
          }
        })
      }

      const depthResult = depthResultRef.current
      const hasDepth = depthResult !== null

      // 采样参数 - 密集均匀采样
      const step = hasDepth ? 4 : 6 // 有深度时采样更密集
      let pointCount = 0

      const posAttr = geometry.attributes.position as THREE.BufferAttribute
      const colorAttr = geometry.attributes.color as THREE.BufferAttribute
      const sizeAttr = geometry.attributes.size as THREE.BufferAttribute

      // 用于实时显示的点云（相机坐标系，用亮度作为深度）
      for (let v = 0; v < sh && pointCount < MAX_POINTS; v += step) {
        for (let u = 0; u < sw && pointCount < MAX_POINTS; u += step) {
          const i = (v * sw + u) * 4
          const r = pixels[i] / 255
          const g = pixels[i + 1] / 255
          const b = pixels[i + 2] / 255
          const brightness = 0.299 * r + 0.587 * g + 0.114 * b

          // 跳过太暗或过曝的区域
          if (brightness < 0.08 || brightness > 0.92) continue

          // 实时显示用亮度作为伪深度
          const displayDepth = 1 - brightness // 亮=近，暗=远

          // 获取3D坐标（简化显示，只用于实时预览）
          const pt = unprojectToCamera(u, v, displayDepth * 0.5, sw, sh)

          // 缩放到显示范围（深度范围增大，需要更小的缩放）
          const displayScale = 0.3
          posAttr.setXYZ(pointCount, pt.x * displayScale, pt.y * displayScale, pt.z * displayScale - 30)

          // 使用原始颜色
          colorAttr.setXYZ(pointCount, r, g, b)

          // 点大小
          sizeAttr.setX(pointCount, 2.5)

          pointCount++
        }
      }

      geometry.setDrawRange(0, pointCount)
      posAttr.needsUpdate = true
      colorAttr.needsUpdate = true
      sizeAttr.needsUpdate = true

      // === 累积点云到世界坐标 ===
      if (enableAccumulation) {
        const orientation = orientationRef.current
        const hasGyro = orientation.alpha !== 0 || orientation.beta !== 0 || orientation.gamma !== 0

        // 判断是否应该累积
        let shouldAccumulate = false

        if (hasGyro) {
          // 基于角度变化
          const alphaDiff = Math.abs(orientation.alpha - lastAccumOrientationRef.current.alpha)
          const betaDiff = Math.abs(orientation.beta - lastAccumOrientationRef.current.beta)
          const threshold = 0.05 // ~3度

          if (alphaDiff > threshold || betaDiff > threshold || accumulationCountRef.current === 0) {
            shouldAccumulate = true
            lastAccumOrientationRef.current = { alpha: orientation.alpha, beta: orientation.beta }
          }
        } else {
          // 无陀螺仪：基于时间（每600ms累积一帧）
          if (now - lastAccumTimeRef.current > 600 || accumulationCountRef.current === 0) {
            shouldAccumulate = true
            lastAccumTimeRef.current = now
          }
        }

        if (shouldAccumulate) {
          const accumPoints: AccumulatedPoint[] = []
          const accumStep = 6 // 累积用更稀疏采样

          for (let v = 0; v < sh; v += accumStep) {
            for (let u = 0; u < sw; u += accumStep) {
              const i = (v * sw + u) * 4
              const r = pixels[i] / 255
              const g = pixels[i + 1] / 255
              const b = pixels[i + 2] / 255
              const brightness = 0.299 * r + 0.587 * g + 0.114 * b

              // 跳过太暗或过曝的区域
              if (brightness < 0.1 || brightness > 0.90) continue

              // 获取深度值
              let depth = 0.5
              if (hasDepth && depthResult) {
                // 使用真实深度估计
                const depthU = Math.floor((u / sw) * depthResult.width)
                const depthV = Math.floor((v / sh) * depthResult.height)
                const depthIdx = depthV * depthResult.width + depthU

                if (depthIdx >= 0 && depthIdx < depthResult.depthMap.length) {
                  const rawDepth = depthResult.depthMap[depthIdx]
                  const range = depthResult.maxDepth - depthResult.minDepth
                  if (range > 0) {
                    // Depth Anything 输出 disparity，大值=近
                    depth = 1 - (rawDepth - depthResult.minDepth) / range
                  }
                }
              } else {
                // 后备：使用亮度估计深度（亮=近，暗=远）
                depth = 1 - brightness
              }

              // 透视反投影到相机坐标系
              const camPoint = unprojectToCamera(u, v, depth, sw, sh)

              // 转换到世界坐标系
              let worldPoint: { x: number; y: number; z: number }
              if (hasGyro) {
                worldPoint = cameraToWorld(camPoint, orientation)
              } else {
                // 无陀螺仪时使用固定朝向，只用深度创建3D
                worldPoint = cameraToWorld(camPoint, { alpha: 0, beta: Math.PI / 2, gamma: 0 })
              }

              accumPoints.push({
                x: worldPoint.x,
                y: worldPoint.y,
                z: worldPoint.z,
                r,
                g,
                b,
                size: 2.0,
              })
            }
          }

          if (accumPoints.length > 0) {
            addPoints(accumPoints)
            accumulationCountRef.current++
          }
        }
      }

      // 状态显示
      const hasGyroDisplay = orientationRef.current.alpha !== 0 || orientationRef.current.beta !== 0
      setStatus(`${pointCount}点 | ${accumulationCountRef.current}帧 | ${hasDepth ? '深度✓' : '等待深度...'} | ${hasGyroDisplay ? '陀螺仪' : '无陀螺仪'}`)
    }

    animate()

    return () => {
      cancelAnimationFrame(frameIdRef.current)
      if (pointsRef.current) {
        scene.remove(pointsRef.current)
        pointsRef.current.geometry.dispose()
        if (pointsRef.current.material instanceof THREE.Material) {
          pointsRef.current.material.dispose()
        }
        pointsRef.current = null
      }
      renderer.dispose()
      renderer.domElement.remove()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, videoElement, width, height, enableAccumulation, enableDepthEstimation])

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-10"
      style={{ width, height }}
    >
      {/* 深度模型加载状态 */}
      {depthStatus === 'loading' && (
        <div className="absolute top-1/3 left-0 right-0 flex justify-center pointer-events-none z-20">
          <div className="bg-black/70 backdrop-blur-sm px-4 py-3 rounded-xl text-center">
            <div className="flex items-center gap-2 text-white">
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="text-sm">深度模型加载中...</span>
            </div>
            <p className="text-xs text-white/50 mt-1">首次加载约需10-30秒</p>
          </div>
        </div>
      )}

      {depthStatus === 'ready' && (
        <div className="absolute top-1/3 left-0 right-0 flex justify-center pointer-events-none z-20 animate-pulse">
          <div className="bg-green-500/20 backdrop-blur-sm px-4 py-2 rounded-xl">
            <span className="text-sm text-green-300">深度模型就绪 - 可以开始录制</span>
          </div>
        </div>
      )}

      {/* 状态信息 */}
      <div className="absolute top-16 left-4 text-xs text-white/60 pointer-events-none bg-black/50 px-2 py-1 rounded">
        {status}
      </div>
    </div>
  )
}
