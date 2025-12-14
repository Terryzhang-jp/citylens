/**
 * CityLens Urban Insight Agent - 城市洞察解读器
 *
 * 简化的 2 步架构：
 * 1. Observer+Storyteller - 观察图片并直接生成深度解读
 * 2. [可选] Fact-Checker - 用 Google Search 验证关键事实
 */

import { GoogleGenAI } from '@google/genai';

const GEMINI_MODEL = 'gemini-2.5-flash';

// 初始化 Gemini 客户端
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  return new GoogleGenAI({ apiKey });
}

// ============================================================
// Step 1: Observer+Storyteller - 观察并讲述城市故事
// ============================================================
const OBSERVER_STORYTELLER_PROMPT = `你是一位资深的城市研究者和故事讲述者，同时具备城市规划、建筑史、社会学的专业背景。你能从街景照片中发现隐藏的故事，并用引人入胜且专业的方式讲述出来。

地点：{location}

## 你的任务

观察这张街景照片，找出 3-5 个值得解读的城市细节，并为每个细节讲述它背后的故事。

## 如何产生有深度的洞察

对于每个细节，你需要思考：

1. **我看到了什么？**（客观描述）
2. **这背后有什么故事？**（核心洞察 - 必须包含专业锚点）
   - 历史维度：具体的年份、事件名称、政策法规
   - 经济维度：具体的经济背景、产业变迁、地价数据
   - 社会维度：具体的社会运动、人口变化、生活方式转变
   - 人物/机构：相关的建筑师、规划师、开发商、政府部门
3. **横向联想**（比较与延伸）
   - 其他城市的类似现象
   - 相关的学术概念或理论
   - 可以类比的案例

## 写作风格

- 像一位知识渊博的教授在给你讲故事，既有趣又专业
- **必须有具体的专业锚点**：年份、政策名称、人物姓名、机构名称
- 如果不确定具体数字，用"大约"、"据说"，但仍要给出估计
- 要有因果推理，解释"为什么"
- 每个解读 200-300 字，信息密度高

## 输出 JSON 格式（严格遵守）

{
  "details": [
    {
      "id": 1,
      "name": "细节名称（10字以内）",
      "positionHint": "图片中的位置",
      "boundingBox": [y_min, x_min, y_max, x_max],
      "phenomenon": "你看到的（1-2句客观描述）",
      "reason": "背后的故事（200-300字，必须包含：具体年份、政策/事件名称、人物/机构、因果推理）",
      "extended": "延伸阅读（100-150字的自然段落，融入书籍引用、相关概念、类似案例，像朋友聊天一样自然）"
    }
  ],
  "summary": "总结（100-150字，将所有细节串联成一个关于这个地方的故事）"
}

## 示例：好的 reason 应该是这样的

"这座高架铁路是东京应对土地稀缺的典型解法。1925年山手线开始环状运营时，地面空间已经捉襟见肘，于是铁路被'抬'到空中。有意思的是，高架桥下的空间并没有被浪费——战后这里发展出阿美横丁这样的平价市场，最初是1946年的黑市，后来在1950年代逐渐合法化。这种'一地多用'的智慧源于东京都市计划的务实传统，某种程度上定义了东京的城市性格：在限制中寻找可能性。建筑师�的文彦称之为'东京式的都市主义'。"

## 示例：好的 extended 应该是这样的

"如果你对这种'夹缝中生长'的城市智慧感兴趣，陣内秀信在《東京の空間人類学》中写道：'东京的魅力在于它的隐藏秩序——表面的混乱下有着精密的空间逻辑。'这种高架下空间利用的做法，和纽约 High Line 公园形成有趣对比——同样是废弃铁路再利用，纽约选择了公园，东京选择了市场，折射出两座城市不同的价值取向。"

注意：
- 不要使用"置信度"、"验证"等内部术语
- 如果某个事实你不确定，用"据说"、"大约"、"可能"等词，但仍要提供专业参考
- 聚焦于讲故事，同时保持学术严谨性`;

// ============================================================
// Step 2: Fact-Checker & Reference Enricher - 验证事实并丰富引用
// ============================================================
const FACT_CHECKER_PROMPT = `你是一位城市研究领域的学术助理。你的任务是验证事实、丰富引用、并为读者提供深入学习的资源。

地点：{location}

当前解读：
{current_analysis}

## 你的任务

### 1. 事实验证
- 搜索验证解读中的关键事实（年份、名称、历史事件）
- 如果发现错误，提供修正

### 2. 丰富引用资源（重点！）
为每个细节搜索并补充：

**书籍推荐**（搜索相关主题的经典著作）：
- 城市研究、建筑史、社会学相关书籍
- 格式：书名、作者、简短说明为什么相关

**在线资源**：
- Wikipedia 相关词条（搜索确认存在）
- 权威网站的相关文章

**学术概念**：
- 搜索确认概念的准确名称
- 补充相关的学术理论或框架

**类似案例**：
- 搜索其他城市的类似现象
- 提供具体的比较参考

## 输出 JSON 格式

{
  "factChecks": [
    {
      "detailId": 1,
      "corrections": ["如有需要修正的内容，没有则为空数组"],
      "enrichedReferences": {
        "books": [
          {"title": "书名", "author": "作者", "relevance": "为什么这本书相关"}
        ],
        "links": [
          {"title": "链接标题", "url": "URL", "type": "wikipedia/article/academic"}
        ],
        "concepts": [
          {"name": "概念名称", "description": "简短解释"}
        ],
        "comparisons": [
          {"city": "城市名", "case": "案例描述", "similarity": "与当前细节的相似之处"}
        ]
      }
    }
  ],
  "additionalInsights": "搜索中发现的额外有趣信息（如有）"
}

## 搜索策略建议

- 用日语/英语搜索可能找到更专业的资源
- 搜索 "[地点] + 都市計画/urban planning/建築史" 等组合
- 搜索 "[概念] + book recommendation" 找书籍
- 搜索 "[现象] + similar cases other cities" 找比较案例`;

// ============================================================
// 辅助函数
// ============================================================

async function callGeminiWithImage(prompt: string, imageBase64: string): Promise<string> {
  const client = getGeminiClient();
  const imageData = imageBase64.replace(/^data:image\/\w+;base64,/, '');

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: imageData,
            },
          },
        ],
      },
    ],
    config: {
      temperature: 0.7,
      maxOutputTokens: 16000,
    },
  });

  return response.text || '';
}

async function callGeminiWithSearch(prompt: string): Promise<string> {
  const client = getGeminiClient();

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      temperature: 0.5,
      maxOutputTokens: 8000,
      tools: [{ googleSearch: {} }],
    },
  });

  return response.text || '';
}

function extractJson(text: string): string {
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) {
    return jsonMatch[1].trim();
  }

  const jsonStartIndex = text.indexOf('{');
  const jsonEndIndex = text.lastIndexOf('}');
  if (jsonStartIndex !== -1 && jsonEndIndex !== -1) {
    return text.slice(jsonStartIndex, jsonEndIndex + 1);
  }

  return text;
}

// ============================================================
// Agent 步骤定义
// ============================================================

export const COVE_STEPS = {
  observer: {
    id: 'observer',
    name: 'Observer',
    description: '观察与解读',
    thinkingPrompt: '正在观察图片，发现隐藏的城市故事...',
  },
  factChecker: {
    id: 'factChecker',
    name: 'Reference Enricher',
    description: '丰富引用',
    thinkingPrompt: '正在搜索书籍、文章和相关案例...',
  },
} as const;

export type CoVeStepId = keyof typeof COVE_STEPS;

export interface CoVeProgressEvent {
  type: 'step_start' | 'step_complete' | 'thinking' | 'done' | 'error';
  step?: CoVeStepId;
  thinking?: string;
  result?: unknown;
  error?: string;
}

// ============================================================
// 主流程：流式版本
// ============================================================

export async function* runCoVeAnalysisStream(
  imageBase64: string,
  location: string,
  enableFactCheck: boolean = true // 默认启用以获取丰富的引用资源
): AsyncGenerator<CoVeProgressEvent> {
  const startTime = Date.now();

  try {
    // Step 1: Observer+Storyteller
    yield { type: 'step_start', step: 'observer', thinking: COVE_STEPS.observer.thinkingPrompt };

    const observerPrompt = OBSERVER_STORYTELLER_PROMPT.replace('{location}', location);
    const observerRaw = await callGeminiWithImage(observerPrompt, imageBase64);

    console.log(`[Urban Insight] Observer completed in ${((Date.now() - startTime) / 1000).toFixed(1)}s`);

    const observerJson = extractJson(observerRaw);
    let analysis;

    try {
      analysis = JSON.parse(observerJson);
      console.log(`[Urban Insight] Found ${analysis.details?.length || 0} details`);
    } catch (e) {
      console.error('[Urban Insight] Failed to parse observer output:', e);
      console.error('[Urban Insight] Raw output preview:', observerJson.slice(0, 500));
      throw new Error('解析分析结果失败');
    }

    yield { type: 'step_complete', step: 'observer', thinking: `发现 ${analysis.details?.length || 0} 个城市细节` };

    // Step 2: Fact-Checker (可选)
    if (enableFactCheck && analysis.details?.length > 0) {
      yield { type: 'step_start', step: 'factChecker', thinking: COVE_STEPS.factChecker.thinkingPrompt };

      const factCheckPrompt = FACT_CHECKER_PROMPT
        .replace('{location}', location)
        .replace('{current_analysis}', JSON.stringify(analysis, null, 2));

      const factCheckRaw = await callGeminiWithSearch(factCheckPrompt);
      console.log(`[Urban Insight] Fact-check completed in ${((Date.now() - startTime) / 1000).toFixed(1)}s total`);

      try {
        const factCheckJson = extractJson(factCheckRaw);
        const factChecks = JSON.parse(factCheckJson);

        // 将 enrichedReferences 合并到 analysis 中
        if (factChecks.factChecks) {
          for (const fc of factChecks.factChecks) {
            const detail = analysis.details.find((d: { id: number }) => d.id === fc.detailId);
            if (detail) {
              // 合并丰富的引用资源
              if (fc.enrichedReferences) {
                // 初始化 references 如果不存在
                if (!detail.references) {
                  detail.references = { concepts: [], comparisons: [], books: [], keywords: [] };
                }

                // 合并书籍（转换格式）
                if (fc.enrichedReferences.books) {
                  const bookStrings = fc.enrichedReferences.books.map(
                    (b: { title: string; author: string; relevance?: string }) =>
                      `《${b.title}》- ${b.author}`
                  );
                  detail.references.books = [...(detail.references.books || []), ...bookStrings];
                }

                // 合并概念
                if (fc.enrichedReferences.concepts) {
                  const conceptNames = fc.enrichedReferences.concepts.map(
                    (c: { name: string }) => c.name
                  );
                  detail.references.concepts = [...(detail.references.concepts || []), ...conceptNames];
                }

                // 合并比较案例
                if (fc.enrichedReferences.comparisons) {
                  const comparisonStrings = fc.enrichedReferences.comparisons.map(
                    (c: { city: string; case: string }) => `${c.city}: ${c.case}`
                  );
                  detail.references.comparisons = [...(detail.references.comparisons || []), ...comparisonStrings];
                }

                // 提取链接作为 citations
                if (fc.enrichedReferences.links) {
                  detail.citations = fc.enrichedReferences.links.map(
                    (l: { title: string; url: string; type?: string }) => ({
                      title: l.title,
                      url: l.url,
                    })
                  );
                }
              }

              // 兼容旧格式的 citations
              if (fc.citations && !detail.citations) {
                detail.citations = fc.citations;
              }
            }
          }
        }

        yield { type: 'step_complete', step: 'factChecker', thinking: '引用资源丰富完成' };
      } catch (e) {
        console.error('[Urban Insight] Fact-check parse error (non-fatal):', e);
        yield { type: 'step_complete', step: 'factChecker', thinking: '引用资源丰富完成（部分）' };
      }
    }

    // 转换输出格式
    const details = (analysis.details || []).map(
      (detail: {
        id: number;
        name: string;
        positionHint: string;
        boundingBox?: [number, number, number, number];
        phenomenon: string;
        reason: string;
        extended?: string; // 新格式：延伸阅读段落
        knowledge?: string; // 旧格式兼容
        citations?: Array<{ title: string; url: string }>;
      }) => ({
        id: detail.id,
        name: detail.name,
        positionHint: detail.positionHint,
        phenomenon: detail.phenomenon,
        reason: detail.reason,
        // 延伸阅读：优先使用 extended，兼容旧的 knowledge
        extended: detail.extended || detail.knowledge || '',
        citations: detail.citations || [],
        boundingBox: detail.boundingBox
          ? {
              yMin: detail.boundingBox[0],
              xMin: detail.boundingBox[1],
              yMax: detail.boundingBox[2],
              xMax: detail.boundingBox[3],
            }
          : undefined,
      })
    );

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[Urban Insight] Total time: ${totalTime}s`);

    yield {
      type: 'done',
      result: {
        details,
        summary: analysis.summary || '',
      },
    };
  } catch (error) {
    console.error('[Urban Insight] Error:', error);
    yield {
      type: 'error',
      error: error instanceof Error ? error.message : '分析失败',
    };
  }
}

// ============================================================
// 主流程：非流式版本
// ============================================================

export async function runCoVeAnalysis(
  imageBase64: string,
  location: string,
  enableFactCheck: boolean = true // 默认启用
): Promise<{
  details: Array<{
    id: number;
    name: string;
    positionHint: string;
    boundingBox?: { yMin: number; xMin: number; yMax: number; xMax: number };
    phenomenon: string;
    reason: string;
    references: {
      concepts: string[];
      comparisons: string[];
      books: string[];
      keywords: string[];
    };
    citations?: Array<{ title: string; url: string }>;
  }>;
  summary: string;
}> {
  // 使用流式版本但收集结果
  for await (const event of runCoVeAnalysisStream(imageBase64, location, enableFactCheck)) {
    if (event.type === 'done' && event.result) {
      return event.result as {
        details: Array<{
          id: number;
          name: string;
          positionHint: string;
          boundingBox?: { yMin: number; xMin: number; yMax: number; xMax: number };
          phenomenon: string;
          reason: string;
          references: {
            concepts: string[];
            comparisons: string[];
            books: string[];
            keywords: string[];
          };
          citations?: Array<{ title: string; url: string }>;
        }>;
        summary: string;
      };
    }
    if (event.type === 'error') {
      throw new Error(event.error || '分析失败');
    }
  }

  throw new Error('分析未完成');
}
