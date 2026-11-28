import type { Metadata } from 'next'
import { Catalog } from '../../../components/storefront/Catalog'

export const metadata: Metadata = {
  title: 'Search',
  robots: { index: false, follow: true },
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return <Catalog params={await searchParams} search />
}
