import Image from 'next/image'
import Link from 'next/link'
import { siteImages } from '../../shared/images'
import { Icon } from './Icon'
import { MobileToolbar } from './MobileToolbar'

const links: [string, string][] = [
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
        src={siteImages.brand.logo}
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
          <div className="header-tools desktop-tools">
            <Link href="/search" className="header-search" aria-label="Search">
              <Icon name="search" />
            </Link>
            <Link href="/account" aria-label="Profile">
              <Icon name="profile" />
            </Link>
            <Link href="/account/wishlist" aria-label="Saved items">
              <Icon name="heart" />
            </Link>
            <Link href="/cart" aria-label="Cart">
              <Icon name="cart" />
            </Link>
          </div>
          <MobileToolbar links={links.filter(([name]) => name !== 'Home')} />
          <div className="header-tools header-profile">
            <Link href="/account" aria-label="Profile">
              <Icon name="profile" />
            </Link>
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
