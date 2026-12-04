import type { Metadata, Viewport } from 'next'
import { Footer, Header } from '../../components/storefront/Shell'
import { getStore } from '../../storefront/catalog'
import './storefront.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SERVER_URL || 'http://localhost:3000'),
  title: { default: 'The Calm Corner', template: '%s | The Calm Corner' },
  description: 'A little green. A little glow. A lot of calm.',
}

// Lets the bottom toolbar pad for the iPhone home indicator.
export const viewport: Viewport = { viewportFit: 'cover' }

export const dynamic = 'force-dynamic'

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const payload = await getStore()
  const [settings, pages] = await Promise.all([
    payload.findGlobal({ slug: 'store-settings', overrideAccess: false }),
    payload.find({
      collection: 'pages',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
  ])
  return (
    <html lang="en">
      <body>
        <Header announcement={settings.announcement} />
        {children}
        <Footer
          pages={pages.docs.map(({ slug, title }) => ({ slug, title }))}
        />
      </body>
    </html>
  )
}
