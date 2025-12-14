/**
 * Chain of Verification (CoVe) 测试 API
 *
 * 测试目的：验证 CoVe 是否能减少 LLM 对图像的过度分析
 */

import { NextResponse } from 'next/server'
import { GoogleGenAI } from '@google/genai'

const GEMINI_MODEL = 'gemini-2.5-flash'

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }
  return new GoogleGenAI({ apiKey })
}

// Step 1: 初始分析
const BASELINE_PROMPT = `你是一位城市规划和建筑专家。请分析这张照片中值得关注的城市细节。

地点：{location}

请识别 3-5 个细节，每个包含：
1. 名称（15字以内）
2. 现象：你看到了什么（客观描述）
3. 原因：为什么会这样（专业解读）
4. 知识：相关的背景知识或引用

请用 JSON 格式输出：
{
  "details": [
    {
      "id": 1,
      "name": "细节名称",
      "phenomenon": "观察到的现象",
      "reason": "背后的原因",
      "knowledge": "相关知识"
    }
  ],
  "summary": "总结"
}`

// Step 2: 生成验证问题
const VERIFICATION_QUESTIONS_PROMPT = `你是一位严谨的事实核查员。

以下是对一张照片的分析结果。请针对每个分析细节，生成 1-2 个验证问题，用于检验分析是否准确、是否有过度解读。

分析结果：
{analysis}

验证问题应该检查：
- 这个判断是否能从图片中直接观察到？
- 年代/风格的推断有依据吗？
- 因果关系是否合理？
- 是否存在过度推测？

请用 JSON 格式输出：
{
  "verificationQuestions": [
    {
      "detailId": 1,
      "detailName": "细节名称",
      "questions": ["问题1", "问题2"]
    }
  ]
}`

// Step 3: 回答验证问题
const ANSWER_VERIFICATION_PROMPT = `请根据这张图片，回答以下验证问题。

重要：你只能基于图片中能直接观察到的内容来回答。如果图片无法提供足够信息来确定答案，请明确说"无法从图片中确定"。

验证问题：
{questions}

请用 JSON 格式输出：
{
  "answers": [
    {
      "detailId": 1,
      "questionAnswers": [
        {
          "question": "问题内容",
          "answer": "回答",
          "confidence": "high/medium/low/cannot_determine",
          "evidenceInImage": "图片中的证据描述，如果无法确定则为 null"
        }
      ]
    }
  ]
}`

// Step 4: 生成修正后的分析
const REVISED_ANALYSIS_PROMPT = `你是一位严谨的城市规划专家。

以下是对一张照片的初始分析，以及针对该分析的验证结果。请根据验证结果，修正初始分析。

初始分析：
{analysis}

验证结果：
{verification}

修正原则：
1. 如果验证显示某个判断"无法从图片中确定"，请删除或修改为更谨慎的表述
2. 区分"直接观察"和"推测"，推测需要标注"可能"、"或许"等
3. 删除缺乏图片证据支持的因果推断
4. 保留有充分证据支持的分析
5. 宁可少说，不要编造

请用 JSON 格式输出修正后的分析：
{
  "details": [
    {
      "id": 1,
      "name": "细节名称",
      "phenomenon": "观察到的现象（仅基于图片可见内容）",
      "reason": "背后的原因（标注确定性程度）",
      "knowledge": "相关知识（如有）",
      "confidence": "high/medium/low",
      "removed_claims": ["被删除的不确定表述1"]
    }
  ],
  "summary": "修正后的总结",
  "methodology_note": "说明哪些内容被修正了，为什么"
}`

async function callGemini(
  client: GoogleGenAI,
  prompt: string,
  imageBase64?: string
): Promise<string> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: prompt }
  ]

  if (imageBase64) {
    const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '')
    parts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: imageData,
      },
    })
  }

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.3,
      maxOutputTokens: 4000,
    },
  })

  return response.text || ''
}

function parseJSON<T>(text: string): T {
  let jsonStr = text
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (jsonMatch) {
    jsonStr = jsonMatch[1]
  }

  const startIdx = jsonStr.indexOf('{')
  const endIdx = jsonStr.lastIndexOf('}')
  if (startIdx !== -1 && endIdx !== -1) {
    jsonStr = jsonStr.slice(startIdx, endIdx + 1)
  }

  return JSON.parse(jsonStr.trim())
}

export async function POST(request: Request) {
  try {
    const { imageBase64, location } = await request.json()

    if (!imageBase64) {
      return NextResponse.json({ error: '缺少图片' }, { status: 400 })
    }

    const client = getClient()
    const loc = location || '未知地点'

    const results: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      location: loc,
    }

    // Step 1: 初始分析
    console.log('[CoVe] Step 1: 生成初始分析...')
    const baselinePrompt = BASELINE_PROMPT.replace('{location}', loc)
    const baselineResponse = await callGemini(client, baselinePrompt, imageBase64)
    const baselineAnalysis = parseJSON(baselineResponse)
    results.step1_baseline = baselineAnalysis

    // Step 2: 生成验证问题
    console.log('[CoVe] Step 2: 生成验证问题...')
    const verificationQPrompt = VERIFICATION_QUESTIONS_PROMPT.replace(
      '{analysis}',
      JSON.stringify(baselineAnalysis, null, 2)
    )
    const verificationQResponse = await callGemini(client, verificationQPrompt)
    const verificationQuestions = parseJSON(verificationQResponse)
    results.step2_verificationQuestions = verificationQuestions

    // Step 3: 回答验证问题
    console.log('[CoVe] Step 3: 回答验证问题...')
    const answerPrompt = ANSWER_VERIFICATION_PROMPT.replace(
      '{questions}',
      JSON.stringify(verificationQuestions, null, 2)
    )
    const answerResponse = await callGemini(client, answerPrompt, imageBase64)
    const verificationAnswers = parseJSON(answerResponse)
    results.step3_verificationAnswers = verificationAnswers

    // Step 4: 生成修正后的分析
    console.log('[CoVe] Step 4: 生成修正后的分析...')
    const revisedPrompt = REVISED_ANALYSIS_PROMPT
      .replace('{analysis}', JSON.stringify(baselineAnalysis, null, 2))
      .replace('{verification}', JSON.stringify(verificationAnswers, null, 2))
    const revisedResponse = await callGemini(client, revisedPrompt, imageBase64)
    const revisedAnalysis = parseJSON(revisedResponse)
    results.step4_revisedAnalysis = revisedAnalysis

    console.log('[CoVe] 完成')

    return NextResponse.json(results)
  } catch (error) {
    console.error('[CoVe] 错误:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    )
  }
}
