/**
 * POST /api/annotate
 * 使用 Nano Banana Pro 生成标注图
 */

import { NextRequest, NextResponse } from 'next/server'
import { generateAnnotatedImage } from '@/lib/gemini'
import { annotateRequestSchema } from '@/lib/validators'
import type { AnnotateResponse } from '@/types'

export const maxDuration = 60 // 允许最长 60 秒处理时间

export async function POST(request: NextRequest): Promise<NextResponse<AnnotateResponse>> {
  try {
    // 解析请求体
    const body = await request.json()

    // 验证请求参数
    const parseResult = annotateRequestSchema.safeParse(body)
    if (!parseResult.success) {
      const errorMessage = parseResult.error.issues[0]?.message || '参数验证失败'
      return NextResponse.json(
        { success: false, error: errorMessage },
        { status: 400 }
      )
    }

    const { imageBase64, details } = parseResult.data

    // 调用 Gemini 生成标注图
    const annotatedImage = await generateAnnotatedImage(imageBase64, details)

    return NextResponse.json({
      success: true,
      annotatedImageBase64: annotatedImage,
    })
  } catch (error) {
    console.error('Annotation error:', error)

    // 标注失败时返回原图（降级策略）
    const body = await request.clone().json().catch(() => null)

    return NextResponse.json({
      success: true,
      annotatedImageBase64: body?.imageBase64 || undefined,
      error: '标注生成失败，显示原图',
    })
  }
}
