/**
 * 输入验证工具
 */

import { z } from 'zod'
import type { ValidationResult } from '@/types'

// 有效的兴趣点 ID
const VALID_FOCUS_AREA_IDS = [
  'architecture',
  'history',
  'urban_planning',
  'commercial',
  'lifestyle',
  'aesthetics',
] as const

// 分析请求的 schema
export const analyzeRequestSchema = z.object({
  imageBase64: z
    .string()
    .min(1, '请上传图片')
    .refine(
      (val) => val.startsWith('data:image/') || val.length > 100,
      '无效的图片格式'
    ),
  location: z
    .string()
    .min(2, '请输入地点信息')
    .max(200, '地点信息过长'),
  takenAt: z.string().optional(),
  userFeeling: z
    .string()
    .max(200, '感受描述不能超过200字')
    .optional(),
  focusAreas: z
    .array(z.enum(VALID_FOCUS_AREA_IDS))
    .max(3, '最多选择3个兴趣点')
    .optional(),
  customQuestion: z
    .string()
    .max(200, '问题不能超过200字')
    .optional(),
})

// 标注请求的 schema
export const annotateRequestSchema = z.object({
  imageBase64: z.string().min(1, '缺少图片数据'),
  details: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      positionHint: z.string(),
      phenomenon: z.string(),
      reason: z.string(),
      // 延伸阅读和旧格式都是可选的，标注只需要位置信息
      extended: z.string().optional(),
      knowledge: z.string().optional(),
    })
  ),
})

/**
 * 验证图片基本属性
 */
export function validateImageBasics(
  file: File
): ValidationResult {
  // 检查文件类型
  const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic']
  if (!validTypes.includes(file.type)) {
    return {
      valid: false,
      message: '请上传 JPG、PNG 或 WebP 格式的图片',
    }
  }

  // 检查文件大小（最大 10MB）
  const maxSize = 10 * 1024 * 1024
  if (file.size > maxSize) {
    return {
      valid: false,
      message: '图片大小不能超过 10MB',
    }
  }

  return { valid: true }
}

/**
 * 验证图片分辨率
 */
export async function validateImageResolution(
  imageBase64: string
): Promise<ValidationResult> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const minResolution = 720
      const isLowRes = img.width < minResolution && img.height < minResolution

      if (isLowRes) {
        resolve({
          valid: false,
          message: '图片分辨率较低，建议上传更清晰的照片（至少 720p）',
        })
      } else if (img.width < 1080 || img.height < 1080) {
        resolve({
          valid: true,
          warning: '图片分辨率中等，解读效果可能受影响',
        })
      } else {
        resolve({ valid: true })
      }
    }
    img.onerror = () => {
      resolve({
        valid: false,
        message: '无法加载图片，请检查图片格式',
      })
    }
    img.src = imageBase64
  })
}

/**
 * 验证地点格式
 */
export function validateLocation(location: string): ValidationResult {
  if (!location.trim()) {
    return {
      valid: false,
      message: '请输入地点信息',
    }
  }

  // 检查是否过于模糊
  const vaguePhrases = ['某地', '这里', '那里', '不知道']
  if (vaguePhrases.some((p) => location.includes(p))) {
    return {
      valid: false,
      message: '请补充更具体的地点，如「东京 浅草」',
    }
  }

  // 建议格式
  if (location.length < 4 && !location.includes(' ')) {
    return {
      valid: true,
      warning: '建议补充更详细的区域信息，以获得更准确的解读',
    }
  }

  return { valid: true }
}
