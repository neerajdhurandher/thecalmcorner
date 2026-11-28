import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Catalog } from '../../../../components/storefront/Catalog'
import { getCollection } from '../../../../storefront/catalog'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  if (slug === 'all')
    return { title: 'Shop All', alternates: { canonical: '/collections/all' } }
  const collection = await getCollection(slug)
  return collection
    ? {
        title: collection.seo?.metaTitle || collection.title,
        description: collection.seo?.metaDescription || collection.description,
        alternates: { canonical: `/collections/${slug}` },
      }
    : {}
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { slug } = await params
  const collection = slug === 'all' ? undefined : await getCollection(slug)
  if (slug !== 'all' && !collection) notFound()
  return (
    <Catalog params={await searchParams} collection={collection || undefined} />
  )
}
