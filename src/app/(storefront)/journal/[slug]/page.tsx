import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getJournalPost } from '../../../../storefront/catalog'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getJournalPost((await params).slug)
  return post
    ? {
        title: post.seo?.metaTitle || post.title,
        description: post.seo?.metaDescription || post.excerpt,
        alternates: { canonical: `/journal/${post.slug}` },
      }
    : {}
}

export default async function JournalPostPage({ params }: Props) {
  const post = await getJournalPost((await params).slug)
  if (!post) notFound()
  return (
    <main id="main" className="wrap section prose">
      <p className="eyebrow">The Calm Corner journal</p>
      <h1>{post.title}</h1>
      {post.excerpt && <p>{post.excerpt}</p>}
      {post.content && <RichText data={post.content} />}
    </main>
  )
}
