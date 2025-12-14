-- Migration: Add tags column
-- Run this in Supabase SQL Editor to add tags support

-- 1. Add tags column to readings table
ALTER TABLE readings ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT NULL;

-- 2. Create GIN index for tag search
CREATE INDEX IF NOT EXISTS readings_tags_idx ON readings USING GIN(tags)
  WHERE tags IS NOT NULL;
