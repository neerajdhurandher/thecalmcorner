'use client'

import { useEffect, useRef } from 'react'

export function Filters({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (ref.current && window.matchMedia('(max-width: 767px)').matches) {
      ref.current.open = false
    }
  }, [])
  return (
    <details className="filters" ref={ref} open>
      {children}
    </details>
  )
}
