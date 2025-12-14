/**
 * POST /api/analyze-cove
 * 使用 CoVe (Chain of Verification) Agent 分析街景图片
 *
 * 与 /api/analyze 接口兼容，但使用 4-agent 验证流程：
 * Perceiver -> Searcher -> Critic -> Synthesizer
 */

import { NextRequest, NextResponse } from 'next/server';
import { runCoVeAnalysis } from '@/lib/cove-agent';
import { analyzeRequestSchema } from '@/lib/validators';
import { validateImage } from '@/lib/gemini';
import type { AnalyzeResponse } from '@/types';

export const maxDuration = 300; // 5分钟，深度分析需要更长时间

export async function POST(request: NextRequest): Promise<NextResponse<AnalyzeResponse>> {
  try {
    // 解析请求体
    const body = await request.json();

    // 验证请求参数
    const parseResult = analyzeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const errorMessage = parseResult.error.issues[0]?.message || '参数验证失败';
      return NextResponse.json(
        { success: false, error: errorMessage },
        { status: 400 }
      );
    }

    const { imageBase64, location } = parseResult.data;

    // 前置校验：检查是否为街景图片（暂时跳过用于测试）
    // const validation = await validateImage(imageBase64);
    // if (!validation.isStreetScene) {
    //   return NextResponse.json(
    //     {
    //       success: false,
    //       error: validation.message || '这张图片似乎不是街景，请换一张试试',
    //     },
    //     { status: 400 }
    //   );
    // }

    console.log('[CoVe] Starting analysis for location:', location);
    const startTime = Date.now();

    // 调用 CoVe Agent 分析
    const result = await runCoVeAnalysis(imageBase64, location);

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[CoVe] Analysis completed in ${duration}s, found ${result.details.length} details`);
    if (result.qualityStats) {
      console.log(`[CoVe] Quality: HIGH=${result.qualityStats.highConfidence}, MEDIUM=${result.qualityStats.mediumConfidence}, removed/revised=${result.qualityStats.removedOrRevised}`);
    }

    return NextResponse.json({
      success: true,
      data: {
        details: result.details,
        summary: result.summary,
        // CoVe 不处理 userFeelingResponse，留空
        userFeelingResponse: undefined,
      },
    });
  } catch (error) {
    console.error('[CoVe] Analysis error:', error);

    const message =
      error instanceof Error ? error.message : '分析失败，请稍后重试';

    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
