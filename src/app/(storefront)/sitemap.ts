import type { MetadataRoute } from 'next'
import { getStore } from '../../storefront/catalog'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getStore()
  const [products, collections, pages, posts, guides] = await Promise.all([
    payload.find({
      collection: 'products',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'product-collections',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'pages',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'journal-posts',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'care-guides',
      where: { status: { equals: 'published' } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
    }),
  ])
  const base = process.env.SERVER_URL || 'http://localhost:3000'
  const entry = (path: string, lastModified?: string) => ({
    url: new URL(path, base).toString(),
    ...(lastModified && { lastModified }),
  })
  return [
    entry('/'),
    entry('/collections/all'),
    entry('/pages/about'),
    entry('/journal'),
    ...products.docs.map((product) =>
      entry(`/products/${product.slug}`, product.updatedAt),
    ),
    ...collections.docs
      .filter((collection) => collection.slug !== 'all')
      .map((collection) =>
        entry(`/collections/${collection.slug}`, collection.updatedAt),
      ),
    ...pages.docs
      .filter((page) => page.slug !== 'about')
      .map((page) => entry(`/pages/${page.slug}`, page.updatedAt)),
    ...posts.docs.map((post) => entry(`/journal/${post.slug}`, post.updatedAt)),
    ...guides.docs.map((guide) =>
      entry(`/care-guides/${guide.slug}`, guide.updatedAt),
    ),
  ]
}
