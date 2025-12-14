'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Compass, ArrowLeft, MapPin, Calendar, Loader2, Trash2, Camera, Sparkles, Search, X, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { UserMenu } from '@/components/features/user-menu'
import { useAuth } from '@/contexts/auth-context'
import { getUserReadings, deleteReading } from '@/services/readings'
import { toast } from 'sonner'
import type { DbReading } from '@/types/database'

export default function HistoryPage() {
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()
  const [readings, setReadings] = useState<DbReading[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  // 格式化日期（提前定义供搜索使用）
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  // 搜索过滤
  const filteredReadings = readings.filter((reading) => {
    if (!searchQuery.trim()) return true

    const query = searchQuery.toLowerCase()

    // 搜索地点
    if (reading.location_text.toLowerCase().includes(query)) return true

    // 搜索标签
    if (reading.tags?.some((tag) => tag.toLowerCase().includes(query))) return true

    // 搜索分析摘要
    if (reading.analysis?.summary?.toLowerCase().includes(query)) return true

    // 搜索用户感想
    if (reading.user_feeling?.toLowerCase().includes(query)) return true

    // 搜索日期 (支持如 "2024年" 或 "12月" 格式)
    const dateStr = formatDate(reading.created_at)
    if (dateStr.includes(query)) return true

    return false
  })

  // 加载历史记录
  useEffect(() => {
    if (isAuthLoading) return

    if (!user) {
      router.push('/')
      return
    }

    const loadReadings = async () => {
      try {
        const data = await getUserReadings(user.id)
        setReadings(data)
      } catch (error) {
        console.error('Failed to load readings:', error)
        toast.error('加载历史记录失败')
      } finally {
        setIsLoading(false)
      }
    }

    loadReadings()
  }, [user, isAuthLoading, router])

  // 删除记录
  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await deleteReading(id)
      setReadings((prev) => prev.filter((r) => r.id !== id))
      toast.success('已删除')
    } catch (error) {
      console.error('Failed to delete reading:', error)
      toast.error('删除失败')
    } finally {
      setDeletingId(null)
    }
  }

  if (isAuthLoading || isLoading) {
    return (
      <main className="min-h-dvh bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-background">
      {/* 头部 */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-sm border-b">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link href="/">
              <Compass className="w-6 h-6 text-primary" />
            </Link>
            <h1 className="text-lg font-semibold">历史记录</h1>
          </div>
          <UserMenu />
        </div>
      </header>

      {/* 主内容区 */}
      <div className="max-w-lg mx-auto px-4 py-6">
        {/* 返回按钮 */}
        <Button
          variant="ghost"
          size="sm"
          className="mb-4 -ml-2"
          onClick={() => router.push('/')}
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          返回
        </Button>

        {/* 搜索框 */}
        {readings.length > 0 && (
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="搜索地点、标签、日期..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {readings.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground mb-4">
                还没有观察记录
              </p>
              <Button onClick={() => router.push('/')}>
                开始第一次记录
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {searchQuery ? (
                <>找到 {filteredReadings.length} 条结果</>
              ) : (
                <>共 {readings.length} 条记录</>
              )}
            </p>

            {filteredReadings.length === 0 && searchQuery ? (
              <Card className="border-dashed">
                <CardContent className="p-6 text-center">
                  <Search className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
                  <p className="text-muted-foreground">没有找到匹配的记录</p>
                  <p className="text-sm text-muted-foreground/70 mt-1">
                    尝试搜索其他关键词
                  </p>
                </CardContent>
              </Card>
            ) : null}

            {filteredReadings.map((reading) => (
              <Card
                key={reading.id}
                className="overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => router.push(`/history/${reading.id}`)}
              >
                <div className="flex">
                  {/* 缩略图 */}
                  <div className="w-24 h-24 flex-shrink-0">
                    <img
                      src={reading.image_url}
                      alt={reading.location_text}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* 信息 */}
                  <CardContent className="flex-1 p-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex items-center gap-1 text-sm text-muted-foreground flex-1 min-w-0">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{reading.location_text}</span>
                        </div>
                        {/* 记录类型标签 */}
                        {reading.reading_type === 'quick' || !reading.analysis ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground shrink-0">
                            <Camera className="w-3 h-3" />
                            快速
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-primary/10 text-primary shrink-0">
                            <Sparkles className="w-3 h-3" />
                            分析
                          </span>
                        )}
                      </div>
                      <p className="text-sm line-clamp-2">
                        {reading.analysis?.summary || reading.user_feeling || reading.location_text}
                      </p>
                      {/* 标签 */}
                      {reading.tags && reading.tags.length > 0 && (
                        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                          <Tag className="w-3 h-3 text-muted-foreground shrink-0" />
                          {reading.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-xs px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3" />
                        {formatDate(reading.created_at)}
                      </div>

                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-destructive hover:text-destructive"
                            disabled={deletingId === reading.id}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {deletingId === reading.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                          <AlertDialogHeader>
                            <AlertDialogTitle>删除记录</AlertDialogTitle>
                            <AlertDialogDescription>
                              确定要删除这条分析记录吗？此操作无法撤销。
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>取消</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(reading.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              删除
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </CardContent>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
