/**
 * Supabase Database Types
 * 数据库类型定义
 */

import type { AnalysisResult, FocusAreaId } from './index'

/**
 * 记录类型
 */
export type ReadingType = 'quick' | 'analyzed'

/**
 * 数据库中的 reading 记录
 */
export interface DbReading {
  id: string
  user_id: string
  image_url: string
  annotated_image_url: string | null
  location_text: string
  latitude: number | null
  longitude: number | null
  taken_at: string | null
  user_feeling: string | null
  focus_areas: FocusAreaId[] | null
  custom_question: string | null
  reading_type: ReadingType
  analysis: AnalysisResult | null
  tags: string[] | null
  is_public: boolean
  created_at: string
  updated_at: string
}

/**
 * 创建 reading 的输入
 */
export interface CreateReadingInput {
  image_url: string
  annotated_image_url?: string | null
  location_text: string
  latitude?: number | null
  longitude?: number | null
  taken_at?: string | null
  user_feeling?: string | null
  focus_areas?: FocusAreaId[] | null
  custom_question?: string | null
  reading_type: ReadingType
  analysis?: AnalysisResult | null
  tags?: string[] | null
  is_public?: boolean
}

/**
 * 更新 reading 的输入
 */
export interface UpdateReadingInput {
  is_public?: boolean
}

/**
 * Supabase Database 类型（用于类型安全的查询）
 */
export type Database = {
  public: {
    Tables: {
      readings: {
        Row: DbReading
        Insert: {
          id?: string
          user_id: string
          image_url: string
          annotated_image_url?: string | null
          location_text: string
          latitude?: number | null
          longitude?: number | null
          taken_at?: string | null
          user_feeling?: string | null
          focus_areas?: FocusAreaId[] | null
          custom_question?: string | null
          reading_type: ReadingType
          analysis?: AnalysisResult | null
          tags?: string[] | null
          is_public?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          image_url?: string
          annotated_image_url?: string | null
          location_text?: string
          latitude?: number | null
          longitude?: number | null
          taken_at?: string | null
          user_feeling?: string | null
          focus_areas?: FocusAreaId[] | null
          custom_question?: string | null
          reading_type?: ReadingType
          analysis?: AnalysisResult | null
          tags?: string[] | null
          is_public?: boolean
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}
