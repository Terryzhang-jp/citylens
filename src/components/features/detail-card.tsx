'use client'

import { useState, useCallback } from 'react'
import { ChevronDown, MapPin, Lightbulb, BookOpen, Sparkles, Loader2, ExternalLink } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DETAIL_COLORS, type CityDetail, type ExplainRequest, type ExplainResponse } from '@/types'

interface DetailCardProps {
  detail: CityDetail
  index: number
  defaultExpanded?: boolean
  location: string  // 需要传入地点信息用于解释上下文
}

/**
 * 将 Markdown 粗体 **text** 转换为高亮 span
 */
function renderHighlightedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const term = part.slice(2, -2)
      return (
        <span
          key={i}
          className="font-semibold text-primary bg-primary/10 px-1 rounded"
        >
          {term}
        </span>
      )
    }
    return <span key={i}>{part}</span>
  })
}

export function DetailCard({ detail, index, defaultExpanded = false, location }: DetailCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const [explanation, setExplanation] = useState<string | null>(null)
  const [isExplaining, setIsExplaining] = useState(false)
  const [showExplanation, setShowExplanation] = useState(false)
  const color = DETAIL_COLORS[index % DETAIL_COLORS.length]

  // 检查是否有延伸阅读
  const hasExtended = detail.extended || detail.knowledge

  // 请求解释
  const handleExplain = useCallback(async () => {
    // 如果已有解释，直接切换显示
    if (explanation) {
      setShowExplanation(!showExplanation)
      return
    }

    setIsExplaining(true)
    setShowExplanation(true)

    try {
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          knowledge: detail.extended || detail.knowledge,
          context: {
            detailName: detail.name,
            location,
          },
        } as ExplainRequest),
      })

      const data: ExplainResponse = await response.json()

      if (data.success && data.explanation) {
        setExplanation(data.explanation)
      } else {
        setExplanation('抱歉，暂时无法生成解释，请稍后重试。')
      }
    } catch {
      setExplanation('网络错误，请稍后重试。')
    } finally {
      setIsExplaining(false)
    }
  }, [detail.extended, detail.knowledge, detail.name, location, explanation, showExplanation])

  return (
    <Card
      className={cn(
        'overflow-hidden transition-all duration-200',
        'border-l-4',
        isExpanded && 'shadow-md'
      )}
      style={{ borderLeftColor: color.hex }}
    >
      {/* 标题栏 - 始终可见 */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-4 flex items-center justify-between text-left hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <Badge
            variant="secondary"
            className="shrink-0"
            style={{
              backgroundColor: `${color.hex}20`,
              color: color.hex,
            }}
          >
            {index + 1}
          </Badge>
          <span className="font-medium">{detail.name}</span>
        </div>
        <ChevronDown
          className={cn(
            'w-5 h-5 text-muted-foreground transition-transform',
            isExpanded && 'rotate-180'
          )}
        />
      </button>

      {/* 展开内容 */}
      <div
        className={cn(
          'grid transition-all duration-200',
          isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
      >
        <div className="overflow-hidden">
          <CardContent className="pt-0 pb-4 px-4 space-y-4">
            {/* 现象描述 */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <MapPin className="w-4 h-4" />
                你看到的
              </div>
              <p className="text-sm leading-relaxed pl-6">{detail.phenomenon}</p>
            </div>

            {/* 背后原因 */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Lightbulb className="w-4 h-4" />
                背后原因
              </div>
              <p className="text-sm leading-relaxed pl-6">{detail.reason}</p>
            </div>

            {/* 延伸阅读 */}
            {hasExtended && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <BookOpen className="w-4 h-4" />
                  延伸阅读
                </div>

                {/* 自然段落 */}
                <p className="text-sm leading-relaxed pl-6 text-muted-foreground">
                  {detail.extended || detail.knowledge}
                </p>

                {/* 引用链接 */}
                {detail.citations && detail.citations.length > 0 && (
                  <div className="pl-6 flex flex-wrap gap-2">
                    {detail.citations.map((citation, i) => (
                      <a
                        key={i}
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary/80 hover:text-primary hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span className="max-w-[200px] truncate">{citation.title}</span>
                      </a>
                    ))}
                  </div>
                )}

                {/* 深入了解按钮 */}
                <div className="pl-6">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleExplain}
                    disabled={isExplaining}
                    className="h-8 px-3 text-xs text-primary hover:text-primary hover:bg-primary/10"
                  >
                    {isExplaining ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        正在生成...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                        {showExplanation ? '收起解释' : '深入了解'}
                      </>
                    )}
                  </Button>
                </div>

                {/* 解释内容 */}
                {showExplanation && (
                  <div
                    className={cn(
                      'ml-6 p-3 rounded-lg bg-muted/50 border border-border/50',
                      'text-sm leading-relaxed'
                    )}
                  >
                    {isExplaining ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        AI 正在解读概念...
                      </div>
                    ) : (
                      explanation && renderHighlightedText(explanation)
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </div>
      </div>
    </Card>
  )
}
