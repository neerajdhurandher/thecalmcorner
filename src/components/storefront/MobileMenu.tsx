'use client'

import Link from 'next/link'
import { useRef } from 'react'
import { Icon } from './Icon'

export function MobileMenu({ links }: { links: [string, string][] }) {
  const menu = useRef<HTMLDetailsElement>(null)
  // Client-side navigation keeps the header mounted, so close the menu explicitly.
  const close = () => menu.current?.removeAttribute('open')

  return (
    <details className="mobile-nav" ref={menu}>
      <summary aria-label="Menu">
        <Icon name="menu" className="menu-open" />
        <Icon name="close" className="menu-close" />
        <span className="tool-label">Menu</span>
      </summary>
      <nav aria-label="Mobile navigation">
        {links.map(([name, href]) => (
          <Link key={name} href={href} onClick={close}>
            {name}
          </Link>
        ))}
        <Link href="/account" className="mobile-nav-profile" onClick={close}>
          <Icon name="profile" />
          Profile
        </Link>
      </nav>
    </details>
  )
}
