import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'BizOS — AI Native BPM',
  description: '意图驱动 · AI 规划 · 规则约束 · 历史沉淀',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
