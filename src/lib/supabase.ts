/**
 * Supabase 客户端配置
 * 用于数据持久化和文件存储（可选功能）
 */

import { createClient } from '@supabase/supabase-js'

// 创建 Supabase 客户端（仅在配置了环境变量时可用）
export function getSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return null
  }

  return createClient(supabaseUrl, supabaseAnonKey)
}

// 服务端 Supabase 客户端（带 service role key）
export function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return null
  }

  return createClient(supabaseUrl, serviceRoleKey)
}

// 检查 Supabase 是否已配置
export function isSupabaseConfigured(): boolean {
  return !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
}

/**
 * 数据库 Schema（供参考，需要在 Supabase 中手动创建）
 *
 * CREATE TABLE readings (
 *   id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
 *   original_image_url TEXT NOT NULL,
 *   annotated_image_url TEXT,
 *   location TEXT NOT NULL,
 *   taken_at TIMESTAMP,
 *   user_feeling TEXT,
 *   details JSONB NOT NULL DEFAULT '[]',
 *   summary TEXT,
 *   feeling_response TEXT,
 *   status TEXT NOT NULL DEFAULT 'processing',
 *   error_message TEXT,
 *   created_at TIMESTAMP DEFAULT NOW()
 * );
 *
 * -- 创建存储桶
 * INSERT INTO storage.buckets (id, name, public)
 * VALUES ('images', 'images', true);
 */
