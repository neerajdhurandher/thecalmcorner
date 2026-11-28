import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Your Bag',
  robots: { index: false },
}

export default function CartPage() {
  return (
    <main id="main" className="wrap section center narrow">
      <p className="eyebrow">Your ritual bag</p>
      <h1>We&apos;re preparing your bag.</h1>
      <p>
        Shopping, gift notes and checkout are not available yet. Explore our
        collection in the meantime.
      </p>
      <Link className="button" href="/collections/all">
        Explore the collection →
      </Link>
    </main>
  )
}
