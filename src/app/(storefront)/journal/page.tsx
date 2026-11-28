import type { Metadata } from 'next'
import Link from 'next/link'
import { getStore } from '../../../storefront/catalog'

export const metadata: Metadata = {
  title: 'Journal & Care',
  alternates: { canonical: '/journal' },
}

export default async function JournalPage() {
  const payload = await getStore()
  const [posts, guides] = await Promise.all([
    payload.find({
      collection: 'journal-posts',
      where: { status: { equals: 'published' } },
      sort: '-publishedAt',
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
  return (
    <main id="main" className="wrap section">
      <p className="eyebrow">Notes from our little corner</p>
      <h1>Journal &amp; Care</h1>
      <p>
        Thoughtful inspiration and practical care for your everyday rituals.
      </p>
      <div className="two-cards editorial-list">
        <section>
          <h2>Journal</h2>
          {posts.docs.length ? (
            posts.docs.map((post) => (
              <article key={post.id}>
                <h3>
                  <Link href={`/journal/${post.slug}`}>{post.title} →</Link>
                </h3>
                {post.excerpt && <p>{post.excerpt}</p>}
              </article>
            ))
          ) : (
            <p>Stories are coming soon.</p>
          )}
        </section>
        <section>
          <h2>Care guides</h2>
          {guides.docs.length ? (
            guides.docs.map((guide) => (
              <article key={guide.id}>
                <h3>
                  <Link href={`/care-guides/${guide.slug}`}>
                    {guide.title} →
                  </Link>
                </h3>
                {guide.excerpt && <p>{guide.excerpt}</p>}
              </article>
            ))
          ) : (
            <p>Care guides are coming soon.</p>
          )}
        </section>
      </div>
    </main>
  )
}
