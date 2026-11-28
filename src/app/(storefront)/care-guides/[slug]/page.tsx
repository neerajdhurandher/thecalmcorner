import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCareGuide } from '../../../../storefront/catalog'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = await getCareGuide((await params).slug)
  return guide
    ? {
        title: guide.seo?.metaTitle || guide.title,
        description: guide.seo?.metaDescription || guide.excerpt,
        alternates: { canonical: `/care-guides/${guide.slug}` },
      }
    : {}
}

export default async function CareGuidePage({ params }: Props) {
  const guide = await getCareGuide((await params).slug)
  if (!guide) notFound()
  return (
    <main id="main" className="wrap section prose">
      <p className="eyebrow">Care &amp; rituals</p>
      <h1>{guide.title}</h1>
      {guide.excerpt && <p>{guide.excerpt}</p>}
      {guide.content && <RichText data={guide.content} />}
    </main>
  )
}
