'use client'

import { useRef, useEffect, useState } from 'react'
import * as THREE from 'three'
import { X, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { usePointCloudStore, AccumulatedPoint } from './point-cloud-store'

interface PointCloudPreviewProps {
  isOpen: boolean
  onClose: () => void
  width: number
  height: number
}

/**
 * 高级点云去噪算法
 *
 * 基于 Open3D 和 PCL 的最佳实践:
 * 1. 体素网格降采样 - 合并邻近点
 * 2. Statistical Outlier Removal (SOR) - 基于统计的离群点去除
 * 3. DBSCAN风格密度过滤 - 保留密集区域
 * 4. 边缘保持平滑 - 让点云更干净
 *
 * @see https://www.open3d.org/docs/latest/tutorial/geometry/pointcloud_outlier_removal.html
 * @see https://pcl.readthedocs.io/projects/tutorials/en/latest/statistical_outlier.html
 */
function denoisePointCloud(points: AccumulatedPoint[]): AccumulatedPoint[] {
  if (points.length === 0) return []

  console.log(`[Denoise] 开始处理 ${points.length} 个点`)

  // === 第1步：体素网格降采样 ===
  // 体素大小需要适应更大的深度范围（2-300）
  const voxelSize = 3.0
  const voxelMap = new Map<string, AccumulatedPoint[]>()

  for (const p of points) {
    const vx = Math.floor(p.x / voxelSize)
    const vy = Math.floor(p.y / voxelSize)
    const vz = Math.floor(p.z / voxelSize)
    const key = `${vx},${vy},${vz}`

    if (!voxelMap.has(key)) {
      voxelMap.set(key, [])
    }
    voxelMap.get(key)!.push(p)
  }

  // 每个体素取质心，记录密度
  const voxelPoints: (AccumulatedPoint & { density: number })[] = []
  for (const pts of voxelMap.values()) {
    let x = 0, y = 0, z = 0, r = 0, g = 0, b = 0
    for (const p of pts) {
      x += p.x; y += p.y; z += p.z
      r += p.r; g += p.g; b += p.b
    }
    const n = pts.length
    voxelPoints.push({
      x: x / n, y: y / n, z: z / n,
      r: r / n, g: g / n, b: b / n,
      size: 1.5 + Math.min(n / 2, 3),
      density: n,
    })
  }

  console.log(`[Denoise] 体素降采样: ${points.length} -> ${voxelPoints.length}`)

  // === 第2步：构建空间哈希 ===
  // 适应更大的坐标范围
  const cellSize = 12
  const spatialHash = new Map<string, (AccumulatedPoint & { density: number })[]>()

  for (const p of voxelPoints) {
    const cx = Math.floor(p.x / cellSize)
    const cy = Math.floor(p.y / cellSize)
    const cz = Math.floor(p.z / cellSize)
    const key = `${cx},${cy},${cz}`
    if (!spatialHash.has(key)) spatialHash.set(key, [])
    spatialHash.get(key)!.push(p)
  }

  // 获取点的邻居
  function getNeighbors(p: AccumulatedPoint, radius: number) {
    const neighbors: (AccumulatedPoint & { density: number })[] = []
    const cx = Math.floor(p.x / cellSize)
    const cy = Math.floor(p.y / cellSize)
    const cz = Math.floor(p.z / cellSize)
    const radiusSq = radius * radius

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const key = `${cx + dx},${cy + dy},${cz + dz}`
          const cell = spatialHash.get(key)
          if (!cell) continue

          for (const q of cell) {
            if (p === q) continue
            const distSq = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2
            if (distSq < radiusSq) {
              neighbors.push(q)
            }
          }
        }
      }
    }
    return neighbors
  }

  // === 第3步：Statistical Outlier Removal (SOR) ===
  // 计算每个点到K个最近邻的平均距离
  // 适应更大的坐标范围
  const K = 8 // 邻居数量
  const searchRadius = 20
  const meanDistances: number[] = []

  for (const p of voxelPoints) {
    const neighbors = getNeighbors(p, searchRadius)
    if (neighbors.length === 0) {
      meanDistances.push(Infinity)
      continue
    }

    // 计算到最近K个邻居的距离
    const distances = neighbors.map(q =>
      Math.sqrt((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2)
    ).sort((a, b) => a - b).slice(0, K)

    const meanDist = distances.reduce((a, b) => a + b, 0) / distances.length
    meanDistances.push(meanDist)
  }

  // 计算全局均值和标准差
  const validDistances = meanDistances.filter(d => d !== Infinity)
  const globalMean = validDistances.reduce((a, b) => a + b, 0) / validDistances.length
  const globalStd = Math.sqrt(
    validDistances.reduce((sum, d) => sum + (d - globalMean) ** 2, 0) / validDistances.length
  )

  // 阈值：mean + stdRatio * std
  const stdRatio = 1.0
  const distanceThreshold = globalMean + stdRatio * globalStd

  console.log(`[Denoise] SOR阈值: mean=${globalMean.toFixed(2)}, std=${globalStd.toFixed(2)}, threshold=${distanceThreshold.toFixed(2)}`)

  // === 第4步：密度过滤 (DBSCAN风格) ===
  // 适应更大的坐标范围
  const minDensityNeighbors = 3 // 最小邻居密度
  const densityRadius = 10

  const filtered: AccumulatedPoint[] = []
  let sorRemoved = 0
  let densityRemoved = 0

  for (let i = 0; i < voxelPoints.length; i++) {
    const p = voxelPoints[i]

    // SOR过滤
    if (meanDistances[i] > distanceThreshold) {
      sorRemoved++
      continue
    }

    // 密度过滤
    const neighbors = getNeighbors(p, densityRadius)
    const totalDensity = neighbors.reduce((sum, n) => sum + n.density, 0) + p.density

    if (neighbors.length < minDensityNeighbors && totalDensity < 5) {
      densityRemoved++
      continue
    }

    // 根据邻居密度调整点大小
    const avgNeighborDensity = neighbors.length > 0
      ? neighbors.reduce((sum, n) => sum + n.density, 0) / neighbors.length
      : 1

    filtered.push({
      x: p.x,
      y: p.y,
      z: p.z,
      r: p.r,
      g: p.g,
      b: p.b,
      size: Math.min(p.size * (1 + avgNeighborDensity * 0.1), 5),
    })
  }

  console.log(`[Denoise] 去除: SOR=${sorRemoved}, 密度=${densityRemoved}`)

  // === 第5步：深度异常检测 - 去除前面异常密集的点 ===
  if (filtered.length === 0) return []

  // 计算深度(z)的统计信息
  const zValues = filtered.map(p => p.z)
  const zMin = Math.min(...zValues)
  const zMax = Math.max(...zValues)
  const zRange = zMax - zMin

  // 将深度分成多个区间，检测前面是否有异常密集
  const numBins = 20
  const binSize = zRange / numBins
  const bins: number[] = new Array(numBins).fill(0)

  for (const p of filtered) {
    const binIdx = Math.min(Math.floor((p.z - zMin) / binSize), numBins - 1)
    bins[binIdx]++
  }

  // 计算每个bin的平均点数
  const avgBinCount = filtered.length / numBins

  // 找出前面（低z值）异常密集的区域
  // 如果前几个bin的点数远超平均值，认为是异常
  let frontCutoff = zMin
  const densityThreshold = avgBinCount * 3 // 超过平均3倍认为异常

  for (let i = 0; i < Math.min(5, numBins); i++) { // 只检查前25%
    if (bins[i] > densityThreshold) {
      // 这个区间异常密集，需要移除
      frontCutoff = zMin + (i + 1) * binSize
      console.log(`[Denoise] 检测到前方异常密集区域: bin ${i}, count=${bins[i]}, avg=${avgBinCount.toFixed(0)}`)
    }
  }

  // 过滤掉前方异常区域的点
  let finalPoints: AccumulatedPoint[]
  if (frontCutoff > zMin) {
    finalPoints = filtered.filter(p => p.z > frontCutoff)
    console.log(`[Denoise] 深度异常过滤: 移除 z < ${frontCutoff.toFixed(1)} 的点, ${filtered.length} -> ${finalPoints.length}`)
  } else {
    finalPoints = filtered
  }

  // === 第6步：移除颜色异常白的点（可能是光源/反光）===
  const colorFiltered = finalPoints.filter(p => {
    // 计算亮度
    const brightness = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b
    // 计算饱和度 (低饱和度 = 接近灰/白)
    const maxC = Math.max(p.r, p.g, p.b)
    const minC = Math.min(p.r, p.g, p.b)
    const saturation = maxC > 0 ? (maxC - minC) / maxC : 0

    // 过滤：高亮度 + 低饱和度 = 白色/灰白色
    if (brightness > 0.85 && saturation < 0.15) {
      return false
    }
    return true
  })

  const colorRemoved = finalPoints.length - colorFiltered.length
  if (colorRemoved > 0) {
    console.log(`[Denoise] 颜色异常过滤: 移除 ${colorRemoved} 个白色点`)
  }

  console.log(`[Denoise] 最终: ${colorFiltered.length} 点 (保留率: ${(colorFiltered.length / points.length * 100).toFixed(1)}%)`)

  return colorFiltered
}

/**
 * 3D 点云预览组件
 * 展示累积的点云数据，支持触摸旋转和缩放
 */
export function PointCloudPreview({
  isOpen,
  onClose,
  width,
  height,
}: PointCloudPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const frameIdRef = useRef<number>(0)

  const [pointCount, setPointCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)

  const { getPoints, hasData } = usePointCloudStore()

  // 相机控制状态
  const controlRef = useRef({
    theta: 0,      // 水平角度
    phi: Math.PI / 3, // 垂直角度
    radius: 150,   // 距离
    targetTheta: 0,
    targetPhi: Math.PI / 3,
    targetRadius: 150,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    lastPinchDist: 0,
  })

  useEffect(() => {
    if (!isOpen || !containerRef.current) return

    setIsLoading(true)

    // 初始化 Three.js
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x0a0a0a)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // 添加环境光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambientLight)

    // 加载累积的点云并去噪
    const rawPoints = getPoints()
    const points = denoisePointCloud(rawPoints)
    setPointCount(points.length)

    if (points.length > 0) {
      // 创建点云几何体
      const positions = new Float32Array(points.length * 3)
      const colors = new Float32Array(points.length * 3)
      const sizes = new Float32Array(points.length)

      // 计算边界用于居中
      let minX = Infinity, maxX = -Infinity
      let minY = Infinity, maxY = -Infinity
      let minZ = Infinity, maxZ = -Infinity

      for (let i = 0; i < points.length; i++) {
        const p = points[i]
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z)
      }

      const centerX = (minX + maxX) / 2
      const centerY = (minY + maxY) / 2
      const centerZ = (minZ + maxZ) / 2
      const maxDim = Math.max(maxX - minX, maxY - minY, maxZ - minZ)

      // 根据点云大小调整相机距离
      controlRef.current.radius = maxDim * 1.5
      controlRef.current.targetRadius = maxDim * 1.5

      for (let i = 0; i < points.length; i++) {
        const p = points[i]
        // 居中点云
        positions[i * 3] = p.x - centerX
        positions[i * 3 + 1] = p.y - centerY
        positions[i * 3 + 2] = p.z - centerZ

        // 保持原始的深度着色
        colors[i * 3] = p.r
        colors[i * 3 + 1] = p.g
        colors[i * 3 + 2] = p.b

        // 保持点的尺寸适中
        sizes[i] = p.size * 1.2
      }

      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1))

      // 创建发光点纹理
      const pointTexture = createPointTexture()

      const material = new THREE.ShaderMaterial({
        uniforms: {
          pointTexture: { value: pointTexture },
        },
        vertexShader: `
          attribute float size;
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * (150.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform sampler2D pointTexture;
          varying vec3 vColor;
          void main() {
            vec4 texColor = texture2D(pointTexture, gl_PointCoord);
            if (texColor.a < 0.05) discard;
            gl_FragColor = vec4(vColor, texColor.a * 0.95);
          }
        `,
        transparent: true,
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })

      const pointCloud = new THREE.Points(geometry, material)
      scene.add(pointCloud)

      // 添加轻微自动旋转
      pointCloud.userData.autoRotate = true
    }

    // 创建发光点纹理
    function createPointTexture(): THREE.Texture {
      const size = 64
      const canvas2d = document.createElement('canvas')
      canvas2d.width = size
      canvas2d.height = size
      const ctx2d = canvas2d.getContext('2d')!

      const gradient = ctx2d.createRadialGradient(
        size / 2, size / 2, 0,
        size / 2, size / 2, size / 2
      )
      gradient.addColorStop(0, 'rgba(255,255,255,1)')
      gradient.addColorStop(0.2, 'rgba(255,255,255,0.9)')
      gradient.addColorStop(0.5, 'rgba(255,255,255,0.4)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')

      ctx2d.fillStyle = gradient
      ctx2d.fillRect(0, 0, size, size)

      const texture = new THREE.CanvasTexture(canvas2d)
      texture.needsUpdate = true
      return texture
    }

    // 更新相机位置
    function updateCamera() {
      const ctrl = controlRef.current

      // 平滑插值
      ctrl.theta += (ctrl.targetTheta - ctrl.theta) * 0.1
      ctrl.phi += (ctrl.targetPhi - ctrl.phi) * 0.1
      ctrl.radius += (ctrl.targetRadius - ctrl.radius) * 0.1

      // 限制垂直角度
      ctrl.phi = Math.max(0.1, Math.min(Math.PI - 0.1, ctrl.phi))

      // 球坐标转笛卡尔坐标
      camera.position.x = ctrl.radius * Math.sin(ctrl.phi) * Math.cos(ctrl.theta)
      camera.position.y = ctrl.radius * Math.cos(ctrl.phi)
      camera.position.z = ctrl.radius * Math.sin(ctrl.phi) * Math.sin(ctrl.theta)

      camera.lookAt(0, 0, 0)
    }

    // 渲染循环
    const animate = () => {
      updateCamera()

      // 自动缓慢旋转
      if (!controlRef.current.isDragging) {
        controlRef.current.targetTheta += 0.002
      }

      renderer.render(scene, camera)
      frameIdRef.current = requestAnimationFrame(animate)
    }

    animate()
    setIsLoading(false)

    // 触摸/鼠标事件处理
    const element = renderer.domElement

    const handleStart = (x: number, y: number) => {
      controlRef.current.isDragging = true
      controlRef.current.lastX = x
      controlRef.current.lastY = y
    }

    const handleMove = (x: number, y: number) => {
      if (!controlRef.current.isDragging) return

      const deltaX = x - controlRef.current.lastX
      const deltaY = y - controlRef.current.lastY

      controlRef.current.targetTheta -= deltaX * 0.01
      controlRef.current.targetPhi += deltaY * 0.01

      controlRef.current.lastX = x
      controlRef.current.lastY = y
    }

    const handleEnd = () => {
      controlRef.current.isDragging = false
    }

    // 缩放处理（适应更大的场景范围）
    const handleZoom = (delta: number) => {
      controlRef.current.targetRadius *= 1 + delta * 0.001
      controlRef.current.targetRadius = Math.max(30, Math.min(1500, controlRef.current.targetRadius))
    }

    // 鼠标事件
    const onMouseDown = (e: MouseEvent) => handleStart(e.clientX, e.clientY)
    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY)
    const onMouseUp = () => handleEnd()
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      handleZoom(e.deltaY)
    }

    // 触摸事件
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        handleStart(e.touches[0].clientX, e.touches[0].clientY)
      } else if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX
        const dy = e.touches[0].clientY - e.touches[1].clientY
        controlRef.current.lastPinchDist = Math.sqrt(dx * dx + dy * dy)
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY)
      } else if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX
        const dy = e.touches[0].clientY - e.touches[1].clientY
        const dist = Math.sqrt(dx * dx + dy * dy)
        const delta = controlRef.current.lastPinchDist - dist
        handleZoom(delta * 2)
        controlRef.current.lastPinchDist = dist
      }
    }

    const onTouchEnd = () => handleEnd()

    element.addEventListener('mousedown', onMouseDown)
    element.addEventListener('mousemove', onMouseMove)
    element.addEventListener('mouseup', onMouseUp)
    element.addEventListener('mouseleave', onMouseUp)
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('touchstart', onTouchStart)
    element.addEventListener('touchmove', onTouchMove)
    element.addEventListener('touchend', onTouchEnd)

    // 清理
    return () => {
      cancelAnimationFrame(frameIdRef.current)

      element.removeEventListener('mousedown', onMouseDown)
      element.removeEventListener('mousemove', onMouseMove)
      element.removeEventListener('mouseup', onMouseUp)
      element.removeEventListener('mouseleave', onMouseUp)
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)

      renderer.dispose()
      renderer.domElement.remove()

      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
    }
  }, [isOpen, width, height, getPoints])

  // 重置视角
  const handleReset = () => {
    controlRef.current.targetTheta = 0
    controlRef.current.targetPhi = Math.PI / 3
    controlRef.current.targetRadius = 150
  }

  // 缩放按钮
  const handleZoomIn = () => {
    controlRef.current.targetRadius *= 0.8
  }

  const handleZoomOut = () => {
    controlRef.current.targetRadius *= 1.2
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* 点云渲染容器 */}
      <div ref={containerRef} className="absolute inset-0" />

      {/* 加载状态 */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-white text-sm">加载中...</div>
        </div>
      )}

      {/* 无数据提示 */}
      {!isLoading && !hasData && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center text-white/70">
            <div className="text-lg mb-2">暂无点云数据</div>
            <div className="text-sm">请先在观察模式中收集数据</div>
          </div>
        </div>
      )}

      {/* 顶部信息栏 */}
      <div className="absolute top-0 left-0 right-0 p-4 flex items-center justify-between z-50">
        <div className="text-white/70 text-sm bg-black/40 px-3 py-1.5 rounded-full backdrop-blur-sm pointer-events-none">
          {pointCount.toLocaleString()} 点
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className="p-3 rounded-full bg-red-500/80 backdrop-blur-sm text-white hover:bg-red-500 transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* 底部控制栏 */}
      <div className="absolute bottom-8 left-0 right-0 flex justify-center gap-4 pointer-events-none">
        <button
          type="button"
          onClick={handleZoomOut}
          className="p-3 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-colors pointer-events-auto"
        >
          <ZoomOut className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="p-3 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-colors pointer-events-auto"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          className="p-3 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-colors pointer-events-auto"
        >
          <ZoomIn className="w-5 h-5" />
        </button>
      </div>

      {/* 操作提示 */}
      <div className="absolute bottom-24 left-0 right-0 flex justify-center pointer-events-none">
        <div className="text-xs text-white/40">
          拖动旋转 · 双指缩放
        </div>
      </div>
    </div>
  )
}
