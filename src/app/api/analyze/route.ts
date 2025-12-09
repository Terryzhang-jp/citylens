/**
 * POST /api/analyze
 * 使用 Gemini 3 Pro 分析街景图片
 */

import { NextRequest, NextResponse } from 'next/server'
import { analyzeStreetScene, validateImage } from '@/lib/gemini'
import { analyzeRequestSchema } from '@/lib/validators'
import type { AnalyzeResponse } from '@/types'

export const maxDuration = 60 // 允许最长 60 秒处理时间

export async function POST(request: NextRequest): Promise<NextResponse<AnalyzeResponse>> {
  try {
    // 解析请求体
    const body = await request.json()

    // 验证请求参数
    const parseResult = analyzeRequestSchema.safeParse(body)
    if (!parseResult.success) {
      const errorMessage = parseResult.error.issues[0]?.message || '参数验证失败'
      return NextResponse.json(
        { success: false, error: errorMessage },
        { status: 400 }
      )
    }

    const { imageBase64, location, takenAt, userFeeling, focusAreas, customQuestion } = parseResult.data

    // 前置校验：检查是否为街景图片
    const validation = await validateImage(imageBase64)
    if (!validation.isStreetScene) {
      return NextResponse.json(
        {
          success: false,
          error: validation.message || '这张图片似乎不是街景，请换一张试试',
        },
        { status: 400 }
      )
    }

    // 调用 Gemini 分析
    const result = await analyzeStreetScene(
      imageBase64,
      location,
      takenAt,
      userFeeling,
      focusAreas,
      customQuestion
    )

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('Analysis error:', error)

    // 根据错误类型返回不同提示
    const message =
      error instanceof Error ? error.message : '分析失败，请稍后重试'

    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    )
  }
}
