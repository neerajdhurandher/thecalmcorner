import Image from 'next/image'
import Link from 'next/link'
import { ProductCard } from '../../components/storefront/ProductCard'
import { siteImages } from '../../shared/images'
import { getProducts } from '../../storefront/catalog'

const categories = [
  {
    title: 'The Green Edit',
    description: 'Living greenery for little everyday rituals.',
    type: 'live_plant',
    image: siteImages.home.collections.greenEdit,
  },
  {
    title: 'The Glow Edit',
    description: 'A softer light for slower evenings.',
    type: 'candle',
    image: siteImages.home.collections.glowEdit,
  },
  {
    title: 'Artificial Botanicals',
    description: 'A touch of green, made to last.',
    type: 'artificial_plant',
    image: siteImages.home.collections.artificialBotanicals,
  },
  {
    title: 'The Calm Duo',
    description: 'A little green and a little glow, together.',
    type: 'bundle',
    image: siteImages.home.collections.calmDuo,
  },
]

export default async function Home() {
  const featured = await getProducts({ limit: 6, sort: 'newest' })
  return (
    <main id="main">
      <section className="hero">
        <div className="wrap hero-inner">
          <div className="hero-card">
            <p className="eyebrow">Botanicals &amp; soy lights · Bengaluru</p>
            <h1>Make Space for a Little Calm.</h1>
            <p>
              Thoughtfully curated indoor plants and soy wax candles, bringing
              warmth, quiet and a little green to your everyday spaces.
            </p>
            <div className="button-row">
              <Link className="button" href="/collections/all">
                Shop our collections →
              </Link>
              <Link className="button button-outline" href="/pages/about">
                Discover our story
              </Link>
            </div>
            <p className="hero-note">
              A LITTLE GREEN. A LITTLE GLOW. A LOT OF CALM.
            </p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <span>✳</span>
            <em>
              small details,
              <br />
              beautifully lived.
            </em>
          </div>
        </div>
      </section>
      <section className="section wrap">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Curated for your spaces</p>
            <h2>Thoughtful Collections</h2>
          </div>
          <Link className="text-link" href="/collections/all">
            Explore all →
          </Link>
        </div>
        <div className="category-grid">
          {categories.map(({ title, description, type, image }) => (
            <Link
              key={type}
              className="category"
              href={`/collections/all?type=${type}`}
            >
              <Image
                className="category-image"
                src={image}
                alt=""
                fill
                sizes="(max-width: 767px) 50vw, 25vw"
              />
              <span className="eyebrow">The Calm Corner</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="text-link">Explore →</span>
            </Link>
          ))}
        </div>
      </section>
      <section className="philosophy">
        <div className="wrap split">
          <div className="philosophy-art">
            <Image
              src={siteImages.home.philosophyBanner}
              alt=""
              fill
              sizes="(max-width: 767px) 100vw, 50vw"
              className="philosophy-image"
            />
            <span>
              THE CALM
              <br />
              CORNER
            </span>
            <h2>
              Our
              <br />
              Philosophy
            </h2>
            <p>We believe that little things can make a space feel special.</p>
          </div>
          <div>
            <p className="eyebrow">Our living philosophy</p>
            <h2>
              Small Details.
              <br />
              Beautifully Lived.
            </h2>
            <p>
              Small details can transform the feeling of a space. We curate
              quiet accompaniments for work tables, sunny sills, and slow
              evenings.
            </p>
            <Link className="text-link" href="/pages/about">
              Our story →
            </Link>
          </div>
        </div>
      </section>
      <section className="section wrap">
        <div className="section-heading">
          <div>
            <p className="eyebrow">A little green, a little glow</p>
            <h2>Featured Botanicals &amp; Lights</h2>
          </div>
          <Link className="text-link" href="/collections/all">
            Shop all →
          </Link>
        </div>
        {featured.docs.length ? (
          <div className="product-grid featured">
            {featured.docs.map((product) => (
              <ProductCard key={product.id} product={product} showViewButton />
            ))}
          </div>
        ) : (
          <p className="empty-state">
            Our collection is being prepared. Please visit again soon.
          </p>
        )}
      </section>
      <section className="section soft-section">
        <div className="wrap center narrow">
          <p className="eyebrow">Intentional rituals</p>
          <h2>The Synergy of Plant &amp; Light</h2>
          <p>
            Bring together the grounding presence of greenery and the comforting
            glow of candlelight.
          </p>
          <Link className="button" href="/collections/all?type=bundle">
            Explore the Calm Duo →
          </Link>
        </div>
      </section>
      <section className="section wrap center">
        <p className="eyebrow">Find your calm corner</p>
        <h2>Little rituals for everyday spaces.</h2>
        <p>
          Work tables, sunny sills, and slow evenings—there is always room for a
          little calm.
        </p>
        <Link className="text-link" href="/collections/all">
          Find your ritual →
        </Link>
      </section>
    </main>
  )
}
