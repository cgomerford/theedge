// src/app/admin/stories/layout.tsx
//
// Loads Inter strictly for Count Stories pages so the rest of x9Lab stays on Red Hat Display.

import { Inter } from 'next/font/google'

const countInter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-count-inter',
  display: 'swap',
})

export default function CountStoriesLayout({ children }: { children: React.ReactNode }) {
  return <div className={countInter.variable}>{children}</div>
}
