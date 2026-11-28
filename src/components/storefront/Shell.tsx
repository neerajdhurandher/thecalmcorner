import Image from 'next/image'
import Link from 'next/link'

const links = [
  ['Home', '/'],
  ['Shop All', '/collections/all'],
  ['The Green Edit', '/collections/all?type=live_plant'],
  ['The Glow Edit', '/collections/all?type=candle'],
  ['The Calm Duo', '/collections/all?type=bundle'],
  ['Our Story', '/pages/about'],
]

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="The Calm Corner home">
      <Image
        className="brand-mark"
        src="/brand/the-calm-corner-logo.png"
        alt=""
        width={52}
        height={52}
        loading="eager"
      />
      <span>
        <strong>THE CALM CORNER</strong>
        <small>BOTANICALS &amp; SOY LIGHTS</small>
      </span>
    </Link>
  )
}

export function Header({ announcement }: { announcement?: string | null }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="announcement">
        {announcement ||
          'Thoughtfully curated for your spaces. A little green. A little glow. A lot of calm.'}
      </div>
      <header className="site-header">
        <div className="header-inner wrap">
          <Brand />
          <nav className="desktop-nav" aria-label="Main navigation">
            {links.map(([name, href]) => (
              <Link key={name} href={href}>
                {name}
              </Link>
            ))}
          </nav>
          <div className="header-tools">
            <Link href="/search" className="header-search" aria-label="Search">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 5 5" />
              </svg>
            </Link>
            <Link href="/account" aria-label="Profile">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
              </svg>
            </Link>
            <Link href="/account/wishlist" aria-label="Saved items">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M20.5 4.5a5 5 0 0 0-7.1 0L12 5.9l-1.4-1.4a5 5 0 0 0-7.1 7.1L12 20l8.5-8.4a5 5 0 0 0 0-7.1Z" />
              </svg>
            </Link>
            <Link href="/cart" aria-label="Cart">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M2 3h3l3 13h11l3-10H6M8 16l-1 3h12" />
                <circle cx="9" cy="21" r="1" />
                <circle cx="18" cy="21" r="1" />
              </svg>
            </Link>
            <details className="mobile-nav">
              <summary aria-label="Open menu">☰</summary>
              <nav aria-label="Mobile navigation">
                {links.map(([name, href]) => (
                  <Link key={name} href={href}>
                    {name}
                  </Link>
                ))}
              </nav>
            </details>
          </div>
        </div>
      </header>
      <div className="delivery-bar">
        <div className="wrap">
          <strong>Regional Plant Courier:</strong> Live plants are delivered to
          eligible PIN codes; candles and artificial botanicals travel PAN
          India.
        </div>
      </div>
    </>
  )
}

export function Footer({
  pages,
}: {
  pages: { slug: string; title: string }[]
}) {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <Brand />
          <p>
            Slow down and inhabit the quiet rhythm of nature. Small details can
            transform the feeling of a space.
          </p>
          <p className="eyebrow">Rooted in Bengaluru, India</p>
        </div>
        <div>
          <h2 className="eyebrow">Shop collections</h2>
          <Link href="/collections/all?type=live_plant">
            Live indoor plants
          </Link>
          <Link href="/collections/all?type=artificial_plant">
            Artificial botanicals
          </Link>
          <Link href="/collections/all?type=candle">Scented soy candles</Link>
          <Link href="/collections/all?type=bundle">The Calm Duos</Link>
        </div>
        <div>
          <h2 className="eyebrow">Explore</h2>
          <Link href="/pages/about">Our story</Link>
          <Link href="/collections/all">Shop all</Link>
          <Link href="/search">Search</Link>
          <Link href="/journal">Journal &amp; care guides</Link>
          {pages
            .filter((page) => page.slug !== 'about')
            .map((page) => (
              <Link key={page.slug} href={`/pages/${page.slug}`}>
                {page.title}
              </Link>
            ))}
        </div>
        <div>
          <h2 className="eyebrow">Stay in our little corner</h2>
          <p>Find more quiet moments and inspiration on Instagram.</p>
          <a
            href="https://www.instagram.com/thecalmcorner.life/"
            target="_blank"
            rel="noopener noreferrer"
          >
            @thecalmcorner.life ↗
          </a>
        </div>
      </div>
      <div className="wrap footer-bottom">
        © {new Date().getFullYear()} The Calm Corner
      </div>
    </footer>
  )
}
