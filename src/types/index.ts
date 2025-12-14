/**
 * CityLens 类型定义
 */

// Bounding Box 坐标 (Gemini 返回格式: [y_min, x_min, y_max, x_max]，范围 0-1000)
export interface BoundingBox {
  yMin: number
  xMin: number
  yMax: number
  xMax: number
}

// 引用来源
export interface Citation {
  title: string
  url: string
}

// 单个城市细节
export interface CityDetail {
  id: number
  name: string
  positionHint: string
  phenomenon: string
  reason: string
  extended?: string       // 延伸阅读（自然段落）
  knowledge?: string      // 旧格式兼容
  citations?: Citation[]  // 引用来源列表
  boundingBox?: BoundingBox  // 可点击区域坐标
  isAnnotated?: boolean
}

// AI 解读结果
export interface AnalysisResult {
  details: CityDetail[]
  summary: string
  userFeelingResponse?: string
}

// 完整的解读记录
export interface Reading {
  id: string
  originalImageUrl: string
  annotatedImageUrl?: string
  location: string
  takenAt?: string
  userFeeling?: string
  analysis: AnalysisResult
  status: ReadingStatus
  errorMessage?: string
  createdAt: string
}

// 解读状态
export type ReadingStatus = 'processing' | 'analyzing' | 'annotating' | 'completed' | 'failed'

// CoVe Agent 步骤
export interface CoVeStep {
  id: string
  name: string
  description: string
  thinkingPrompt: string
}

// CoVe Agent 状态
export interface CoVeAgentState {
  currentStep: string | null
  completedSteps: string[]
  thinking: string | null
  stepThinking: Record<string, string>
}

// 兴趣点/关注维度
export const FOCUS_AREAS = [
  {
    id: 'architecture',
    label: '建筑设计',
    icon: '🏛️',
    description: '建筑风格、结构、材质、年代',
  },
  {
    id: 'history',
    label: '历史文化',
    icon: '📜',
    description: '历史痕迹、文化符号、时代变迁',
  },
  {
    id: 'urban_planning',
    label: '城市规划',
    icon: '🛣️',
    description: '道路设计、空间布局、基础设施',
  },
  {
    id: 'commercial',
    label: '商业生态',
    icon: '🏪',
    description: '店铺类型、招牌设计、产业聚集',
  },
  {
    id: 'lifestyle',
    label: '生活方式',
    icon: '🚶',
    description: '人的行为、日常痕迹、社区氛围',
  },
  {
    id: 'aesthetics',
    label: '视觉美学',
    icon: '🎨',
    description: '色彩搭配、光影效果、视觉层次',
  },
] as const

export type FocusAreaId = (typeof FOCUS_AREAS)[number]['id']
export type FocusArea = (typeof FOCUS_AREAS)[number]

// API 请求类型
export interface AnalyzeRequest {
  imageBase64: string
  location: string
  takenAt?: string
  userFeeling?: string
  focusAreas?: FocusAreaId[]
  customQuestion?: string
}

export interface AnnotateRequest {
  imageBase64: string
  details: CityDetail[]
}

// API 响应类型
export interface AnalyzeResponse {
  success: boolean
  data?: AnalysisResult
  error?: string
}

// 知识解释请求
export interface ExplainRequest {
  knowledge: string       // 延伸阅读文本
  context: {
    detailName: string
    location: string
  }
}

// 知识解释响应
export interface ExplainResponse {
  success: boolean
  explanation?: string  // Markdown 格式，用 **term** 标注关键术语
  error?: string
}

export interface AnnotateResponse {
  success: boolean
  annotatedImageBase64?: string
  error?: string
}

// 前置校验结果
export interface ValidationResult {
  valid: boolean
  message?: string
  warning?: string
}

// 颜色配置（色盲友好）
export const DETAIL_COLORS = [
  { name: '蓝色', hex: '#0077BB' },
  { name: '橙色', hex: '#EE7733' },
  { name: '青色', hex: '#009988' },
  { name: '黄色', hex: '#CCBB44' },
  { name: '品红', hex: '#EE3377' },
  { name: '灰紫', hex: '#AA3377' },
  { name: '深青', hex: '#33BBEE' },
] as const

export type DetailColor = (typeof DETAIL_COLORS)[number]
