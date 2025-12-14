/**
 * POST /api/tag
 * 使用 Gemini 2.0 Flash 为图片生成标签
 */

import { NextRequest, NextResponse } from 'next/server'
import { generateImageTags } from '@/lib/gemini'

interface TagRequest {
  imageBase64?: string
  imageUrl?: string
}

interface TagResponse {
  success: boolean
  tags?: string[]
  error?: string
}

export const maxDuration = 30 // 30秒超时

export async function POST(request: NextRequest): Promise<NextResponse<TagResponse>> {
  try {
    const body: TagRequest = await request.json()

    let imageBase64 = body.imageBase64

    // 如果提供的是 URL，先获取图片
    if (!imageBase64 && body.imageUrl) {
      try {
        const response = await fetch(body.imageUrl)
        const arrayBuffer = await response.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)
        imageBase64 = `data:image/jpeg;base64,${buffer.toString('base64')}`
      } catch {
        return NextResponse.json(
          { success: false, error: '无法获取图片' },
          { status: 400 }
        )
      }
    }

    if (!imageBase64) {
      return NextResponse.json(
        { success: false, error: '请提供图片' },
        { status: 400 }
      )
    }

    // 调用 Gemini 生成标签
    const tags = await generateImageTags(imageBase64)

    return NextResponse.json({
      success: true,
      tags,
    })
  } catch (error) {
    console.error('Tag generation error:', error)

    return NextResponse.json(
      { success: false, error: '标签生成失败' },
      { status: 500 }
    )
  }
}
