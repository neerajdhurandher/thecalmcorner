import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

export const metadata: Metadata = { title: 'Account', robots: { index: false } }

export default async function AccountPage({
  params,
}: {
  params: Promise<{ section?: string[] }>
}) {
  const section = (await params).section || []
  if (
    section.length > 1 ||
    (section[0] && !['orders', 'addresses', 'wishlist'].includes(section[0]))
  )
    notFound()
  const title =
    section[0] === 'wishlist'
      ? 'Your wishlist'
      : section[0] === 'orders'
        ? 'Your orders'
        : section[0] === 'addresses'
          ? 'Your addresses'
          : 'Your account'
  return (
    <main id="main" className="wrap section center narrow">
      <p className="eyebrow">The Calm Corner</p>
      <h1>{title}</h1>
      <p>
        Customer accounts and saved items are being prepared and are not
        available yet.
      </p>
      <Link className="button" href="/collections/all">
        Explore the collection →
      </Link>
    </main>
  )
}
