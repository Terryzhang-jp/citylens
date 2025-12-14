/**
 * Readings Service
 * 处理分析记录的存储和检索
 */

import { getSupabaseBrowserClient, getPublicUrl } from '@/lib/supabase'
import type { DbReading, CreateReadingInput, ReadingType } from '@/types/database'

/**
 * 将 base64 图片上传到 Supabase Storage
 */
export async function uploadImage(
  userId: string,
  base64Image: string
): Promise<string> {
  const supabase = getSupabaseBrowserClient()

  // 从 base64 提取数据
  const base64Data = base64Image.split(',')[1]
  const mimeType = base64Image.match(/data:(.*?);/)?.[1] || 'image/jpeg'
  const extension = mimeType.split('/')[1] || 'jpg'

  // 转换为 Blob
  const byteCharacters = atob(base64Data)
  const byteNumbers = new Array(byteCharacters.length)
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i)
  }
  const byteArray = new Uint8Array(byteNumbers)
  const blob = new Blob([byteArray], { type: mimeType })

  // 生成唯一文件名
  const timestamp = Date.now()
  const fileName = `${userId}/${timestamp}.${extension}`

  // 上传到 Storage
  const { error } = await supabase.storage
    .from('readings')
    .upload(fileName, blob, {
      contentType: mimeType,
      upsert: false,
    })

  if (error) {
    throw new Error(`Failed to upload image: ${error.message}`)
  }

  // 返回公开 URL
  return getPublicUrl('readings', fileName)
}

/**
 * 创建新的分析记录
 */
export async function createReading(
  userId: string,
  input: CreateReadingInput
): Promise<DbReading> {
  const supabase = getSupabaseBrowserClient()

  const { data, error } = await supabase
    .from('readings')
    .insert({
      user_id: userId,
      ...input,
    } as Record<string, unknown>)
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create reading: ${error.message}`)
  }

  return data as DbReading
}

/**
 * 快速保存记录（不经过 AI 分析）
 */
export interface QuickSaveInput {
  imageBase64: string
  locationText: string
  latitude?: number
  longitude?: number
  takenAt?: string
  userFeeling?: string
}

export async function createQuickReading(
  userId: string,
  input: QuickSaveInput
): Promise<DbReading> {
  // 上传图片
  const imageUrl = await uploadImage(userId, input.imageBase64)

  // 创建记录
  return createReading(userId, {
    image_url: imageUrl,
    location_text: input.locationText,
    latitude: input.latitude,
    longitude: input.longitude,
    taken_at: input.takenAt,
    user_feeling: input.userFeeling,
    reading_type: 'quick',
    analysis: null,
  })
}

/**
 * 获取用户的分析记录列表
 */
export async function getUserReadings(
  userId: string,
  limit = 20,
  offset = 0
): Promise<DbReading[]> {
  const supabase = getSupabaseBrowserClient()

  const { data, error } = await supabase
    .from('readings')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    throw new Error(`Failed to fetch readings: ${error.message}`)
  }

  return (data as DbReading[]) || []
}

/**
 * 获取单个分析记录
 */
export async function getReading(id: string): Promise<DbReading | null> {
  const supabase = getSupabaseBrowserClient()

  const { data, error } = await supabase
    .from('readings')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null // Not found
    }
    throw new Error(`Failed to fetch reading: ${error.message}`)
  }

  return data as DbReading
}

/**
 * 更新分析记录的公开状态
 */
export async function updateReadingPublicStatus(
  id: string,
  isPublic: boolean
): Promise<void> {
  const supabase = getSupabaseBrowserClient()

  const { error } = await supabase
    .from('readings')
    .update({ is_public: isPublic } as Record<string, unknown>)
    .eq('id', id)

  if (error) {
    throw new Error(`Failed to update reading: ${error.message}`)
  }
}

/**
 * 删除分析记录
 */
export async function deleteReading(id: string): Promise<void> {
  const supabase = getSupabaseBrowserClient()

  const { error } = await supabase
    .from('readings')
    .delete()
    .eq('id', id)

  if (error) {
    throw new Error(`Failed to delete reading: ${error.message}`)
  }
}

/**
 * 更新记录的标签
 */
export async function updateReadingTags(
  id: string,
  tags: string[]
): Promise<void> {
  const supabase = getSupabaseBrowserClient()

  const { error } = await supabase
    .from('readings')
    .update({ tags } as Record<string, unknown>)
    .eq('id', id)

  if (error) {
    throw new Error(`Failed to update tags: ${error.message}`)
  }
}

/**
 * 获取公开的分析记录（用于 CityLens Map）
 */
export async function getPublicReadings(
  limit = 100,
  bounds?: {
    north: number
    south: number
    east: number
    west: number
  }
): Promise<DbReading[]> {
  const supabase = getSupabaseBrowserClient()

  let query = supabase
    .from('readings')
    .select('*')
    .eq('is_public', true)
    .not('latitude', 'is', null)
    .not('longitude', 'is', null)
    .order('created_at', { ascending: false })
    .limit(limit)

  // 如果提供了边界，筛选范围内的记录
  if (bounds) {
    query = query
      .gte('latitude', bounds.south)
      .lte('latitude', bounds.north)
      .gte('longitude', bounds.west)
      .lte('longitude', bounds.east)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to fetch public readings: ${error.message}`)
  }

  return (data as DbReading[]) || []
}
