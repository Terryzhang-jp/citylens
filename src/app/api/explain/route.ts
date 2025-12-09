/**
 * POST /api/explain
 * 解释知识串联中的专业术语和概念
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { explainKnowledge } from '@/lib/gemini'
import type { ExplainResponse } from '@/types'

// 请求验证 schema
const explainRequestSchema = z.object({
  knowledge: z.string().min(1, '缺少知识内容'),
  context: z.object({
    detailName: z.string().min(1, '缺少细节名称'),
    location: z.string().min(1, '缺少地点信息'),
  }),
})

export async function POST(request: NextRequest): Promise<NextResponse<ExplainResponse>> {
  try {
    const body = await request.json()

    // 验证请求
    const parseResult = explainRequestSchema.safeParse(body)
    if (!parseResult.success) {
      const errorMessage = parseResult.error.issues[0]?.message || '参数验证失败'
      return NextResponse.json(
        { success: false, error: errorMessage },
        { status: 400 }
      )
    }

    const { knowledge, context } = parseResult.data

    // 调用 Gemini 解释
    const explanation = await explainKnowledge(
      knowledge,
      context.detailName,
      context.location
    )

    return NextResponse.json({
      success: true,
      explanation,
    })
  } catch (error) {
    console.error('Explain error:', error)

    const message =
      error instanceof Error ? error.message : '解释生成失败，请稍后重试'

    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    )
  }
}
