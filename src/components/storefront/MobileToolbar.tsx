'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon, type IconName } from './Icon'
import { MobileMenu } from './MobileMenu'

const items: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/account/wishlist', label: 'Saved', icon: 'heart' },
  { href: '/search', label: 'Search', icon: 'search' },
  { href: '/cart', label: 'Cart', icon: 'cart' },
]

export function MobileToolbar({ links }: { links: [string, string][] }) {
  const pathname = usePathname()

  return (
    <nav className="header-tools mobile-tools" aria-label="Quick navigation">
      {items.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? 'page' : undefined}
        >
          <Icon name={icon} />
          <span className="tool-label">{label}</span>
        </Link>
      ))}
      <MobileMenu links={links} />
    </nav>
  )
}
