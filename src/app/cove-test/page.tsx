'use client'

import { useState, useCallback } from 'react'

interface Detail {
  id: number
  name: string
  phenomenon: string
  reason: string
  knowledge: string
  confidence?: string
  removed_claims?: string[]
}

interface BaselineAnalysis {
  details: Detail[]
  summary: string
}

interface VerificationQuestion {
  detailId: number
  detailName: string
  questions: string[]
}

interface QuestionAnswer {
  question: string
  answer: string
  confidence: string
  evidenceInImage: string | null
}

interface VerificationAnswer {
  detailId: number
  questionAnswers: QuestionAnswer[]
}

interface RevisedAnalysis {
  details: Detail[]
  summary: string
  methodology_note: string
}

interface CoVeResult {
  timestamp: string
  location: string
  step1_baseline: BaselineAnalysis
  step2_verificationQuestions: { verificationQuestions: VerificationQuestion[] }
  step3_verificationAnswers: { answers: VerificationAnswer[] }
  step4_revisedAnalysis: RevisedAnalysis
}

export default function CoVeTestPage() {
  const [imageBase64, setImageBase64] = useState<string | null>(null)
  const [location, setLocation] = useState('东京大学驹场校区 (Komaba Campus)')
  const [loading, setLoading] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)
  const [result, setResult] = useState<CoVeResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      setImageBase64(event.target?.result as string)
    }
    reader.readAsDataURL(file)
  }, [])

  const runTest = async () => {
    if (!imageBase64) return

    setLoading(true)
    setCurrentStep(1)
    setError(null)
    setResult(null)

    try {
      // 模拟进度（实际 API 是同步的，但我们可以显示进度）
      const progressInterval = setInterval(() => {
        setCurrentStep((prev) => Math.min(prev + 1, 4))
      }, 3000)

      const response = await fetch('/api/cove-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, location }),
      })

      clearInterval(progressInterval)

      if (!response.ok) {
        throw new Error('API 请求失败')
      }

      const data = await response.json()
      setResult(data)
      setCurrentStep(5)
    } catch (err) {
      setError(err instanceof Error ? err.message : '未知错误')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-bold mb-2">Chain of Verification 实验</h1>
        <p className="text-neutral-400 mb-6">
          测试 CoVe 是否能减少 LLM 对图像的过度分析
        </p>

        {/* 输入区域 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* 图片上传 */}
          <div className="bg-neutral-900 rounded-xl p-4">
            <h2 className="font-medium mb-3">测试图片</h2>
            {imageBase64 ? (
              <div className="relative">
                <img
                  src={imageBase64}
                  alt="测试图片"
                  className="w-full rounded-lg"
                />
                <button
                  onClick={() => setImageBase64(null)}
                  className="absolute top-2 right-2 bg-black/50 px-2 py-1 rounded text-sm"
                >
                  更换
                </button>
              </div>
            ) : (
              <label className="block border-2 border-dashed border-neutral-700 rounded-lg p-8 text-center cursor-pointer hover:border-neutral-500 transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <span className="text-neutral-400">点击上传图片</span>
              </label>
            )}
          </div>

          {/* 配置 */}
          <div className="bg-neutral-900 rounded-xl p-4">
            <h2 className="font-medium mb-3">配置</h2>
            <label className="block mb-4">
              <span className="text-sm text-neutral-400">地点</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full mt-1 px-3 py-2 bg-neutral-800 rounded-lg border border-neutral-700 focus:border-blue-500 outline-none"
              />
            </label>

            <button
              onClick={runTest}
              disabled={!imageBase64 || loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
            >
              {loading ? '运行中...' : '运行 CoVe 测试'}
            </button>

            {/* 进度指示 */}
            {loading && (
              <div className="mt-4 space-y-2">
                {[
                  'Step 1: 生成初始分析',
                  'Step 2: 生成验证问题',
                  'Step 3: 回答验证问题',
                  'Step 4: 生成修正分析',
                ].map((step, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-2 text-sm ${
                      currentStep > i + 1
                        ? 'text-green-400'
                        : currentStep === i + 1
                        ? 'text-blue-400'
                        : 'text-neutral-500'
                    }`}
                  >
                    {currentStep > i + 1 ? '✓' : currentStep === i + 1 ? '●' : '○'}
                    {step}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 mb-6">
            <p className="text-red-200">{error}</p>
          </div>
        )}

        {/* 结果展示 */}
        {result && (
          <div className="space-y-6">
            {/* 对比摘要 */}
            <div className="bg-neutral-900 rounded-xl p-6">
              <h2 className="text-xl font-bold mb-4">对比摘要</h2>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-neutral-800 rounded-lg p-4">
                  <div className="text-3xl font-bold text-orange-400">
                    {result.step1_baseline.details.length}
                  </div>
                  <div className="text-sm text-neutral-400">初始分析细节数</div>
                </div>
                <div className="bg-neutral-800 rounded-lg p-4">
                  <div className="text-3xl font-bold text-green-400">
                    {result.step4_revisedAnalysis.details.length}
                  </div>
                  <div className="text-sm text-neutral-400">修正后细节数</div>
                </div>
              </div>

              {result.step4_revisedAnalysis.methodology_note && (
                <div className="bg-blue-900/30 border border-blue-700/50 rounded-lg p-4">
                  <h3 className="font-medium mb-2 text-blue-300">方法论说明</h3>
                  <p className="text-sm text-neutral-300">
                    {result.step4_revisedAnalysis.methodology_note}
                  </p>
                </div>
              )}
            </div>

            {/* Step 1: 初始分析 */}
            <div className="bg-neutral-900 rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4 text-orange-400">
                Step 1: 初始分析（未验证）
              </h2>
              <div className="space-y-4">
                {result.step1_baseline.details.map((detail) => (
                  <div key={detail.id} className="bg-neutral-800 rounded-lg p-4">
                    <h3 className="font-medium">{detail.name}</h3>
                    <p className="text-sm text-neutral-400 mt-1">
                      <strong>现象：</strong>
                      {detail.phenomenon}
                    </p>
                    <p className="text-sm text-neutral-400 mt-1">
                      <strong>原因：</strong>
                      {detail.reason}
                    </p>
                    <p className="text-sm text-neutral-400 mt-1">
                      <strong>知识：</strong>
                      {detail.knowledge}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-neutral-800 rounded-lg">
                <strong className="text-sm">总结：</strong>
                <p className="text-sm text-neutral-300 mt-1">
                  {result.step1_baseline.summary}
                </p>
              </div>
            </div>

            {/* Step 2: 验证问题 */}
            <div className="bg-neutral-900 rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4 text-yellow-400">
                Step 2: 验证问题
              </h2>
              <div className="space-y-4">
                {result.step2_verificationQuestions.verificationQuestions.map(
                  (vq) => (
                    <div key={vq.detailId} className="bg-neutral-800 rounded-lg p-4">
                      <h3 className="font-medium mb-2">{vq.detailName}</h3>
                      <ul className="space-y-1">
                        {vq.questions.map((q, i) => (
                          <li
                            key={i}
                            className="text-sm text-neutral-400 flex items-start gap-2"
                          >
                            <span className="text-yellow-500">?</span>
                            {q}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Step 3: 验证回答 */}
            <div className="bg-neutral-900 rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4 text-purple-400">
                Step 3: 验证回答
              </h2>
              <div className="space-y-4">
                {result.step3_verificationAnswers.answers.map((va) => (
                  <div key={va.detailId} className="bg-neutral-800 rounded-lg p-4">
                    {va.questionAnswers.map((qa, i) => (
                      <div key={i} className="mb-3 last:mb-0">
                        <p className="text-sm text-neutral-500">
                          Q: {qa.question}
                        </p>
                        <p className="text-sm mt-1">
                          A: {qa.answer}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-xs px-2 py-0.5 rounded ${
                              qa.confidence === 'high'
                                ? 'bg-green-900 text-green-300'
                                : qa.confidence === 'medium'
                                ? 'bg-yellow-900 text-yellow-300'
                                : qa.confidence === 'low'
                                ? 'bg-orange-900 text-orange-300'
                                : 'bg-red-900 text-red-300'
                            }`}
                          >
                            {qa.confidence}
                          </span>
                          {qa.evidenceInImage && (
                            <span className="text-xs text-neutral-500">
                              证据: {qa.evidenceInImage}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Step 4: 修正后的分析 */}
            <div className="bg-neutral-900 rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4 text-green-400">
                Step 4: 修正后的分析
              </h2>
              <div className="space-y-4">
                {result.step4_revisedAnalysis.details.map((detail) => (
                  <div key={detail.id} className="bg-neutral-800 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium">{detail.name}</h3>
                      {detail.confidence && (
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${
                            detail.confidence === 'high'
                              ? 'bg-green-900 text-green-300'
                              : detail.confidence === 'medium'
                              ? 'bg-yellow-900 text-yellow-300'
                              : 'bg-orange-900 text-orange-300'
                          }`}
                        >
                          {detail.confidence}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-neutral-400 mt-1">
                      <strong>现象：</strong>
                      {detail.phenomenon}
                    </p>
                    <p className="text-sm text-neutral-400 mt-1">
                      <strong>原因：</strong>
                      {detail.reason}
                    </p>
                    {detail.knowledge && (
                      <p className="text-sm text-neutral-400 mt-1">
                        <strong>知识：</strong>
                        {detail.knowledge}
                      </p>
                    )}
                    {detail.removed_claims && detail.removed_claims.length > 0 && (
                      <div className="mt-2 p-2 bg-red-900/30 rounded">
                        <p className="text-xs text-red-300 font-medium">
                          被移除的表述：
                        </p>
                        <ul className="text-xs text-red-200 mt-1">
                          {detail.removed_claims.map((claim, i) => (
                            <li key={i}>× {claim}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-neutral-800 rounded-lg">
                <strong className="text-sm">总结：</strong>
                <p className="text-sm text-neutral-300 mt-1">
                  {result.step4_revisedAnalysis.summary}
                </p>
              </div>
            </div>

            {/* 原始 JSON */}
            <details className="bg-neutral-900 rounded-xl p-6">
              <summary className="cursor-pointer font-medium">
                查看完整 JSON 结果
              </summary>
              <pre className="mt-4 p-4 bg-neutral-950 rounded-lg overflow-auto text-xs">
                {JSON.stringify(result, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </div>
    </div>
  )
}
