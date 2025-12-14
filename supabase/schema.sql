-- ============================================
-- CityLens Database Schema
-- 在 Supabase SQL Editor 中执行此文件
-- ============================================

-- 1. 创建 readings 表（分析记录）
CREATE TABLE IF NOT EXISTS readings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- 图片
  image_url TEXT NOT NULL,
  annotated_image_url TEXT,
  
  -- 地点信息
  location_text TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  
  -- 时间
  taken_at DATE,
  
  -- 用户输入
  user_feeling TEXT,
  focus_areas TEXT[],
  custom_question TEXT,

  -- 记录类型: 'quick' (快速记录) 或 'analyzed' (AI 分析)
  reading_type TEXT NOT NULL DEFAULT 'analyzed',

  -- AI 分析结果 (快速记录时为空)
  analysis JSONB DEFAULT NULL,

  -- AI 自动生成的标签（最多3个）
  tags TEXT[] DEFAULT NULL,

  -- 公开设置（用于未来的 CityLens Map）
  is_public BOOLEAN NOT NULL DEFAULT false,
  
  -- 元数据
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 创建索引
CREATE INDEX IF NOT EXISTS readings_user_id_idx ON readings(user_id);
CREATE INDEX IF NOT EXISTS readings_created_at_idx ON readings(created_at DESC);
CREATE INDEX IF NOT EXISTS readings_is_public_idx ON readings(is_public) WHERE is_public = true;

-- 地理位置索引（用于未来的地图查询）
CREATE INDEX IF NOT EXISTS readings_location_idx ON readings(latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

-- 标签索引（用于搜索）
CREATE INDEX IF NOT EXISTS readings_tags_idx ON readings USING GIN(tags)
  WHERE tags IS NOT NULL;

-- 3. 启用 Row Level Security
ALTER TABLE readings ENABLE ROW LEVEL SECURITY;

-- 4. RLS 策略
-- 用户只能查看自己的记录
CREATE POLICY "Users can view own readings"
  ON readings FOR SELECT
  USING (auth.uid() = user_id);

-- 用户只能创建自己的记录
CREATE POLICY "Users can create own readings"
  ON readings FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 用户只能更新自己的记录
CREATE POLICY "Users can update own readings"
  ON readings FOR UPDATE
  USING (auth.uid() = user_id);

-- 用户只能删除自己的记录
CREATE POLICY "Users can delete own readings"
  ON readings FOR DELETE
  USING (auth.uid() = user_id);

-- 公开的记录所有人可见（用于 CityLens Map）
CREATE POLICY "Public readings are viewable by everyone"
  ON readings FOR SELECT
  USING (is_public = true);

-- 5. 自动更新 updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_readings_updated_at
  BEFORE UPDATE ON readings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 6. 创建 Storage Bucket（用于图片存储）
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'readings',
  'readings', 
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 7. Storage RLS 策略
-- 允许认证用户上传
CREATE POLICY "Authenticated users can upload images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'readings' 
    AND auth.role() = 'authenticated'
  );

-- 允许所有人查看（图片是公开的）
CREATE POLICY "Anyone can view images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'readings');

-- 允许用户删除自己的图片
CREATE POLICY "Users can delete own images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'readings'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
