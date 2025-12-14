/**
 * Gemini API 封装
 * - Gemini 3 Pro: 文字解读
 * - Nano Banana Pro (Gemini 3 Pro Image): 图像标注
 */

import { GoogleGenAI, Modality } from '@google/genai'
import type { AnalysisResult, CityDetail, FocusAreaId } from '@/types'

// 模型 ID
const GEMINI_3_PRO = 'gemini-3-pro-preview'
const NANO_BANANA_PRO = 'gemini-3-pro-image-preview'
const GEMINI_FLASH = 'gemini-2.5-flash' // 用于快速校验和解释
const GEMINI_2_FLASH = 'gemini-2.0-flash' // 用于快速打标

// 初始化 Gemini 客户端
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }
  return new GoogleGenAI({ apiKey })
}

// 重试配置
const RETRY_CONFIG = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
}

/**
 * 带重试的异步函数执行器
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number
    initialDelayMs?: number
    maxDelayMs?: number
    backoffMultiplier?: number
    onRetry?: (attempt: number, error: Error) => void
  } = {}
): Promise<T> {
  const {
    maxRetries = RETRY_CONFIG.maxRetries,
    initialDelayMs = RETRY_CONFIG.initialDelayMs,
    maxDelayMs = RETRY_CONFIG.maxDelayMs,
    backoffMultiplier = RETRY_CONFIG.backoffMultiplier,
    onRetry,
  } = options

  let lastError: Error = new Error('Unknown error')
  let delay = initialDelayMs

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))

      if (attempt === maxRetries) {
        break
      }

      onRetry?.(attempt, lastError)

      // 等待后重试
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * backoffMultiplier, maxDelayMs)
    }
  }

  throw lastError
}

// 兴趣点维度映射
const FOCUS_AREA_PROMPTS: Record<FocusAreaId, { priority: string; guidance: string }> = {
  architecture: {
    priority: '建筑形态（高度、密度、年代、材质、风格）',
    guidance: '重点分析建筑的设计风格、结构特点、材质选择、年代特征，以及建筑之间的协调性。',
  },
  history: {
    priority: '时间痕迹（新旧并置、历史遗存、变迁证据）',
    guidance: '重点识别历史文化符号、年代痕迹、传统与现代的交融，解读场所的历史变迁故事。',
  },
  urban_planning: {
    priority: '道路设计（宽度、铺装、人车分离）和基础设施（电线、路灯、排水）',
    guidance: '重点分析空间布局、交通组织、基础设施规划，从城市规划专业角度解读设计决策。',
  },
  commercial: {
    priority: '商业/招牌（店铺类型、设计、产业聚集）',
    guidance: '重点分析商业业态分布、招牌设计风格、产业聚集特征，解读商业生态和消费文化。',
  },
  lifestyle: {
    priority: '人的行为（使用方式、停留点、社区氛围）',
    guidance: '重点观察人的活动痕迹、生活方式线索、社区互动空间，解读日常生活与城市空间的关系。',
  },
  aesthetics: {
    priority: '视觉元素（色彩、光影、层次、构图）',
    guidance: '重点分析色彩搭配、光影效果、视觉层次，从美学角度解读场景的视觉魅力和氛围营造。',
  },
}

// 解读 Prompt 模板
const ANALYSIS_PROMPT = `你是一位城市规划、建筑设计和城市文化的专家。请分析这张街景照片，从专业角度解读其中的城市细节。

地点信息：{location}
{takenAtInfo}
{userFeelingInfo}
{customQuestionInfo}

请识别并解读这张图片中值得关注的城市细节，数量由你根据图片内容自行判断。如果图片中没有明显的城市细节可分析，可以返回空数组。每个细节包含：

1. **细节名称**：简洁的标题（15字以内）
2. **你看到的现象**：客观描述（1-2句）
3. **背后的原因**：从城市规划、历史、经济、文化角度的解释
4. **知识串联**：相关的书籍、电影、学术研究或跨城市对比。注意：请优先选择最贴切、最有启发性的引用，而非最著名的。避免总是引用柯布西耶、简·雅各布斯等"标准答案"，多元视角更有价值——可以是小众但精准的学者观点、地方性研究、纪录片、文学作品、甚至当地人的俗语。如果著名引用确实最合适，当然可以用。
5. **位置描述**：该细节在图片中的大致位置（如"图片左上方"、"画面中央偏下"等）
6. **边界框**：该细节在图片中的 2D 边界框坐标，格式为 [y_min, x_min, y_max, x_max]，坐标范围 0-1000

{focusAreaSection}

{userFeelingGuidance}

请严格按照以下 JSON 格式输出，不要添加任何额外文字或 markdown 标记：
{
  "details": [
    {
      "id": 1,
      "name": "细节名称",
      "positionHint": "图片中的位置描述",
      "box_2d": [y_min, x_min, y_max, x_max],
      "phenomenon": "你看到的现象",
      "reason": "背后的原因",
      "knowledge": "知识串联"
    }
  ],
  "summary": "总结性文字，将这张照片的多个细节串联起来，说明它们如何共同反映了这个地区的特点",
  "userFeelingResponse": "如果用户提供了感受，在此回应用户的主观体验与客观分析的关联"
}`

// 默认观察优先级（当用户不指定兴趣点时使用）
const DEFAULT_PRIORITY_SECTION = `观察优先级：
- 基础设施（电线、路灯、排水）
- 道路设计（宽度、铺装、人车关系）
- 建筑形态（高度、密度、年代、材质）
- 商业/招牌（店铺类型、设计、产业聚集）
- 街道家具（凸面镜、护栏、设备）
- 人的行为（使用方式、停留点）
- 时间痕迹（新旧并置、更新证据）`

// 用户感受引导映射
const FEELING_GUIDANCE_MAP: Record<string, string> = {
  安静: '用户感受到"安静"，请优先识别与此相关的元素：人流密度、道路宽度、商业活跃度、隔音设施等，并在总结中呼应这一感受。',
  旧: '用户感受到"旧"或"怀旧"，请优先识别与此相关的元素：建筑年代、外墙材质、维护状态、建筑风格演变等，并侧重历史变迁的解读。',
  拥挤: '用户感受到"拥挤"，请优先识别与此相关的元素：道路宽度、建筑密度、天空可见度、人车分离等，并分析空间压迫感的来源。',
  奇怪: '用户感受到"奇怪"或"困惑"，请优先识别异常设计元素、功能性妥协、历史遗留问题等，并解释设计决策背后的逻辑。',
  舒适: '用户感受到"舒适"，请优先识别人性化设计、宜居性指标、空间心理学相关元素，并分析舒适感的来源。',
  压抑: '用户感受到"压抑"，请分析空间压迫感来源、密度控制问题，并提出改善可能性。',
}

/**
 * 构建兴趣点相关的 prompt 部分
 */
function buildFocusAreaSection(focusAreas?: FocusAreaId[]): string {
  if (!focusAreas || focusAreas.length === 0) {
    return DEFAULT_PRIORITY_SECTION
  }

  const priorities = focusAreas.map((id) => `- ${FOCUS_AREA_PROMPTS[id].priority}`).join('\n')
  const guidances = focusAreas.map((id) => FOCUS_AREA_PROMPTS[id].guidance).join('\n')

  return `用户关注的重点维度（请优先分析这些方面）：
${priorities}

分析指引：
${guidances}`
}

/**
 * 使用 Gemini 3 Pro 分析街景图片
 */
export async function analyzeStreetScene(
  imageBase64: string,
  location: string,
  takenAt?: string,
  userFeeling?: string,
  focusAreas?: FocusAreaId[],
  customQuestion?: string
): Promise<AnalysisResult> {
  const client = getGeminiClient()

  // 构建 prompt
  let prompt = ANALYSIS_PROMPT
    .replace('{location}', location)
    .replace('{takenAtInfo}', takenAt ? `拍摄时间：${takenAt}` : '')
    .replace('{userFeelingInfo}', userFeeling ? `用户感受：${userFeeling}` : '')
    .replace('{customQuestionInfo}', customQuestion ? `用户想特别了解：${customQuestion}` : '')
    .replace('{focusAreaSection}', buildFocusAreaSection(focusAreas))

  // 根据用户感受添加引导
  let feelingGuidance = ''
  if (userFeeling) {
    for (const [keyword, guidance] of Object.entries(FEELING_GUIDANCE_MAP)) {
      if (userFeeling.includes(keyword)) {
        feelingGuidance = guidance
        break
      }
    }
  }
  // 如果有自定义问题，也添加到引导中
  if (customQuestion) {
    feelingGuidance += feelingGuidance
      ? `\n\n此外，请在分析中尽量回答用户的问题：「${customQuestion}」`
      : `请在分析中尽量回答用户的问题：「${customQuestion}」`
  }
  prompt = prompt.replace('{userFeelingGuidance}', feelingGuidance)

  // 准备图片数据
  const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  // 使用重试机制调用 API 并解析响应
  return withRetry(
    async () => {
      // 调用 Gemini 3 Pro API
      const response = await client.models.generateContent({
        model: GEMINI_3_PRO,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: imageData,
                },
              },
            ],
          },
        ],
        config: {
          temperature: 0.7,
          topP: 0.95,
          maxOutputTokens: 10000,
        },
      })

      const text = response.text || ''

      // 如果响应为空，抛出错误触发重试
      if (!text.trim()) {
        throw new Error('AI 返回空响应')
      }

      // 解析 JSON 响应
      // 尝试提取 JSON（处理可能的 markdown 代码块）
      let jsonStr = text
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (jsonMatch) {
        jsonStr = jsonMatch[1]
      }

      // 尝试找到 JSON 对象的开始和结束
      const jsonStartIndex = jsonStr.indexOf('{')
      const jsonEndIndex = jsonStr.lastIndexOf('}')
      if (jsonStartIndex !== -1 && jsonEndIndex !== -1) {
        jsonStr = jsonStr.slice(jsonStartIndex, jsonEndIndex + 1)
      }

      try {
        const parsed = JSON.parse(jsonStr.trim())

        // 验证必要字段存在
        if (!parsed.details || !Array.isArray(parsed.details)) {
          throw new Error('响应缺少 details 字段')
        }

        // 转换 details，将 box_2d 数组转为 boundingBox 对象
        const details = (parsed.details || []).map((detail: {
          id: number
          name: string
          positionHint: string
          box_2d?: [number, number, number, number]
          phenomenon: string
          reason: string
          knowledge: string
        }) => ({
          id: detail.id,
          name: detail.name,
          positionHint: detail.positionHint,
          phenomenon: detail.phenomenon,
          reason: detail.reason,
          knowledge: detail.knowledge,
          boundingBox: detail.box_2d ? {
            yMin: detail.box_2d[0],
            xMin: detail.box_2d[1],
            yMax: detail.box_2d[2],
            xMax: detail.box_2d[3],
          } : undefined,
        }))

        return {
          details,
          summary: parsed.summary || '',
          userFeelingResponse: parsed.userFeelingResponse,
        }
      } catch (parseError) {
        console.error('Failed to parse Gemini response:', text.slice(0, 500))
        throw new Error('AI 返回格式错误')
      }
    },
    {
      maxRetries: 3,
      initialDelayMs: 1000,
      onRetry: (attempt, error) => {
        console.log(`Analysis retry attempt ${attempt}/3: ${error.message}`)
      },
    }
  )
}

// 标注 Prompt 模板
const ANNOTATION_PROMPT = `请在这张图片上标注以下细节区域。

要求：
1. 不改变原图内容，仅叠加标注层
2. 每个细节使用指定颜色的半透明填充（透明度30%）
3. 在填充区域外围添加同色的高亮边框（3px）
4. 在图片边缘放置标签框，用引导线连接到对应区域
5. 标签格式：「细节N：名称」
6. 确保标签不遮挡重要内容

细节列表：
{detailsList}

颜色分配：
细节一：#0077BB（蓝色）
细节二：#EE7733（橙色）
细节三：#009988（青色）
细节四：#CCBB44（黄色）
细节五：#EE3377（品红）
细节六：#AA3377（灰紫）
细节七：#33BBEE（深青）

请生成标注后的图片。`

/**
 * 使用 Nano Banana Pro 生成标注图
 */
export async function generateAnnotatedImage(
  imageBase64: string,
  details: CityDetail[]
): Promise<string> {
  const client = getGeminiClient()

  // 构建细节列表
  const detailsList = details
    .map((d, i) => `- 细节${i + 1}：${d.name}（位置：${d.positionHint}）`)
    .join('\n')

  const prompt = ANNOTATION_PROMPT.replace('{detailsList}', detailsList)

  // 准备图片数据
  const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  try {
    // 调用 Nano Banana Pro (Gemini 3 Pro Image) API
    // 关键：设置 responseModalities 包含 IMAGE
    const response = await client.models.generateContent({
      model: NANO_BANANA_PRO,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imageData,
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.4,
        responseModalities: [Modality.TEXT, Modality.IMAGE],
      },
    })

    // 检查是否有图片响应
    if (response.candidates && response.candidates[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData?.data) {
          const mimeType = part.inlineData.mimeType || 'image/png'
          return `data:${mimeType};base64,${part.inlineData.data}`
        }
      }
    }

    // 如果没有生成图片，返回原图
    console.warn('Nano Banana Pro did not generate an annotated image, returning original')
    return imageBase64
  } catch (error) {
    console.error('Failed to generate annotated image:', error)
    // 降级：返回原图
    return imageBase64
  }
}

// 知识解释 Prompt 模板
const EXPLAIN_PROMPT = `你是一位知识渊博的城市研究专家。请解释以下"延伸阅读"内容中涉及的专业术语、人名、理论、书籍等概念。

延伸阅读内容：
{knowledge}

相关上下文：
- 城市细节：{detailName}
- 地点：{location}

请用一段流畅的文字解释其中的关键概念，让读者能够理解这些术语的含义及其与当前场景的关联。

要求：
1. 用 **粗体** 标注关键术语（人名、概念、理论、书籍等）
2. 解释要通俗易懂，避免过于学术化
3. 适当关联到当前的城市细节场景
4. 控制在 150-250 字左右
5. 直接输出解释文字，不要有标题或前缀`

/**
 * 使用 Gemini 解释知识串联中的概念
 */
export async function explainKnowledge(
  knowledge: string,
  detailName: string,
  location: string
): Promise<string> {
  const client = getGeminiClient()

  const prompt = EXPLAIN_PROMPT
    .replace('{knowledge}', knowledge)
    .replace('{detailName}', detailName)
    .replace('{location}', location)

  const response = await client.models.generateContent({
    model: GEMINI_FLASH, // 使用快速模型，降低延迟
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    config: {
      temperature: 0.5,
      maxOutputTokens: 10000,
    },
  })

  return response.text || ''
}

/**
 * 前置校验：检查图片是否为街景
 */
export async function validateImage(imageBase64: string): Promise<{
  isStreetScene: boolean
  message?: string
}> {
  const client = getGeminiClient()

  const prompt = `判断这张图片是否为城市街景照片（包括街道、建筑外观、城市公共空间等）。

请直接回答 JSON 格式：
{"isStreetScene": true/false, "reason": "简短原因"}`

  const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  try {
    const response = await client.models.generateContent({
      model: GEMINI_FLASH,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imageData,
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        maxOutputTokens: 10000,
      },
    })

    const text = response.text || ''

    // 解析响应
    let jsonStr = text
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1]
    }

    const parsed = JSON.parse(jsonStr.trim())
    return {
      isStreetScene: parsed.isStreetScene === true,
      message: parsed.reason,
    }
  } catch {
    // 校验失败时默认通过，让主流程继续
    return { isStreetScene: true }
  }
}

// 图片打标 Prompt 模板
const TAG_PROMPT = `分析这张街景照片，为其生成1-3个最能描述照片内容的中文标签。

要求：
1. 标签应该简洁、直观，便于分类和搜索
2. 每个标签2-4个字
3. 从以下维度选择最相关的：
   - 场景类型：街道、胡同、商业街、住宅区、公园、地铁站等
   - 建筑特征：高楼、老建筑、工业风、传统建筑等
   - 元素特点：招牌、霓虹灯、绿植、涂鸦、自行车等
   - 氛围感受：复古、现代、文艺、市井、宁静等
   - 时间特征：夜景、黄昏、雨天等
4. 不要输出解释，只输出标签

请直接返回 JSON 格式：
{"tags": ["标签1", "标签2", "标签3"]}`

/**
 * 使用 Gemini 2.0 Flash 为图片生成标签
 */
export async function generateImageTags(imageBase64: string): Promise<string[]> {
  const client = getGeminiClient()

  const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  try {
    const response = await client.models.generateContent({
      model: GEMINI_2_FLASH,
      contents: [
        {
          role: 'user',
          parts: [
            { text: TAG_PROMPT },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imageData,
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.3,
        maxOutputTokens: 200,
      },
    })

    const text = response.text || ''

    // 解析响应
    let jsonStr = text
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1]
    }

    // 找到 JSON 对象
    const jsonStartIndex = jsonStr.indexOf('{')
    const jsonEndIndex = jsonStr.lastIndexOf('}')
    if (jsonStartIndex !== -1 && jsonEndIndex !== -1) {
      jsonStr = jsonStr.slice(jsonStartIndex, jsonEndIndex + 1)
    }

    const parsed = JSON.parse(jsonStr.trim())

    // 确保返回数组且不超过3个标签
    if (Array.isArray(parsed.tags)) {
      return parsed.tags.slice(0, 3)
    }

    return []
  } catch (error) {
    console.error('Failed to generate tags:', error)
    return []
  }
}
