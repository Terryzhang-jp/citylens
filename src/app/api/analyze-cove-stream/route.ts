/**
 * POST /api/analyze-cove-stream
 * 使用 CoVe Agent 分析街景图片（流式输出）
 *
 * 返回 Server-Sent Events，实时显示 agent 状态
 */

import { NextRequest } from 'next/server';
import { runCoVeAnalysisStream, COVE_STEPS } from '@/lib/cove-agent';
import { analyzeRequestSchema } from '@/lib/validators';

export const maxDuration = 120; // 2分钟，简化架构后应该更快

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const parseResult = analyzeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      const errorMessage = parseResult.error.issues[0]?.message || '参数验证失败';
      return new Response(
        JSON.stringify({ success: false, error: errorMessage }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const { imageBase64, location } = parseResult.data;

    // 创建 ReadableStream 用于 SSE
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        const sendEvent = (event: string, data: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        // 发送初始化事件，包含所有步骤信息
        sendEvent('init', {
          steps: Object.values(COVE_STEPS),
          location,
        });

        try {
          // 运行流式分析
          for await (const event of runCoVeAnalysisStream(imageBase64, location)) {
            switch (event.type) {
              case 'step_start':
                sendEvent('step_start', {
                  step: event.step,
                  stepInfo: COVE_STEPS[event.step!],
                  thinking: event.thinking,
                });
                break;

              case 'step_complete':
                sendEvent('step_complete', {
                  step: event.step,
                  thinking: event.thinking,
                });
                break;

              case 'done':
                sendEvent('done', {
                  success: true,
                  data: event.result,
                });
                break;

              case 'error':
                sendEvent('error', {
                  success: false,
                  error: event.error,
                });
                break;
            }
          }
        } catch (error) {
          sendEvent('error', {
            success: false,
            error: error instanceof Error ? error.message : '分析失败',
          });
        }

        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('[CoVe Stream] Error:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : '分析失败',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
