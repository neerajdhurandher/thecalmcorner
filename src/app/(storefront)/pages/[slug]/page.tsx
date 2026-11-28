import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPage } from '../../../../storefront/catalog'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = await getPage(slug)
  if (!page && slug !== 'about') return {}
  return {
    title: page?.seo?.metaTitle || page?.title || 'Our Story',
    description: page?.seo?.metaDescription,
    alternates: { canonical: `/pages/${slug}` },
  }
}

export default async function ContentPage({ params }: Props) {
  const { slug } = await params
  const page = await getPage(slug)
  if (!page && slug !== 'about') notFound()
  if (page)
    return (
      <main id="main" className="wrap section prose">
        <p className="eyebrow">The Calm Corner</p>
        <h1>{page.title}</h1>
        {page.content && <RichText data={page.content} />}
      </main>
    )
  return (
    <main id="main">
      <section className="story-hero center">
        <p className="eyebrow">Our philosophy &amp; heritage</p>
        <h1>Creating Little Corners of Calm</h1>
        <p>
          <em>A little green. A little glow. A lot of calm.</em>
        </p>
      </section>
      <section className="wrap section split">
        <div className="story-art">
          <span>✳</span>
          <p>
            THE CALM CORNER
            <br />
            BENGALURU
          </p>
        </div>
        <div>
          <p className="eyebrow">The genesis</p>
          <h2>The spaces we live in deserve attention, warmth &amp; soul.</h2>
          <p>
            The Calm Corner began with a simple, quiet thought: our everyday
            spaces should never be mere transit zones between busy routines.
            They deserve unhurried presence, gentle warmth, and genuine
            personality.
          </p>
          <p>
            We curate quiet accompaniments for work tables, sunny sills, and
            slow evenings.
          </p>
        </div>
      </section>
      <section className="soft-section section">
        <div className="wrap">
          <div className="center">
            <p className="eyebrow">Dual elements of well-being</p>
            <h2>The Two Pillars of Everyday Rest</h2>
          </div>
          <div className="two-cards">
            <article>
              <p className="eyebrow">Pillar 01</p>
              <h3>Why Plants?</h3>
              <p>
                Living greenery invites a little of the outdoors into our
                everyday spaces.
              </p>
              <Link
                className="text-link"
                href="/collections/all?type=live_plant"
              >
                Explore the Green Edit →
              </Link>
            </article>
            <article>
              <p className="eyebrow">Pillar 02</p>
              <h3>Why Candles?</h3>
              <p>
                A gentle glow can make room for a quieter moment at the end of
                the day.
              </p>
              <Link className="text-link" href="/collections/all?type=candle">
                Explore the Glow Edit →
              </Link>
            </article>
          </div>
        </div>
      </section>
      <section className="section wrap center narrow">
        <p className="eyebrow">Your turn to breathe</p>
        <h2>Ready to bring a little calm into your everyday spaces?</h2>
        <Link className="button" href="/collections/all">
          Explore our curated collections →
        </Link>
      </section>
    </main>
  )
}
