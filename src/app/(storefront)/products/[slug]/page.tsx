import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ProductCard } from '../../../../components/storefront/ProductCard'
import { ProductOptions } from '../../../../components/storefront/ProductOptions'
import type { Media } from '../../../../payload-types'
import {
  getProduct,
  getProducts,
  getVariants,
} from '../../../../storefront/catalog'
import { label, productImage } from '../../../../storefront/utils'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug)
  if (!product) return {}
  const image = productImage(product)
  return {
    title: product.seo?.metaTitle || product.title,
    description: product.seo?.metaDescription || product.description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: image?.url ? { images: [image.url] } : undefined,
  }
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug)
  if (!product) notFound()
  const [variants, related] = await Promise.all([
    getVariants(product.id),
    getProducts({ type: 'bundle', limit: 4 }),
  ])
  const images = (product.images || [])
    .map((item) => item.image)
    .filter(
      (image): image is Media & { url: string } =>
        typeof image === 'object' && Boolean(image.url),
    )
  const url = new URL(
    `/products/${product.slug}`,
    process.env.SERVER_URL || 'http://localhost:3000',
  ).toString()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: product.title,
        description: product.description,
        image: images.map((image) => new URL(image.url, url).toString()),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: new URL('/', url).toString(),
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Shop',
            item: new URL('/collections/all', url).toString(),
          },
          { '@type': 'ListItem', position: 3, name: product.title, item: url },
        ],
      },
    ],
  }
  return (
    <main id="main" className="wrap section">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/collections/all">Shop</Link> /{' '}
        <span>{product.title}</span>
      </nav>
      <div className="product-detail">
        <div className="detail-gallery">
          {images.length ? (
            images.map((image, index) => (
              <a
                className="detail-image"
                key={image.id}
                href={image.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open full-size image: ${image.alt}`}
              >
                <Image
                  src={image.url}
                  alt={image.alt}
                  fill
                  sizes="(max-width: 800px) 100vw, 55vw"
                  priority={index === 0}
                  unoptimized={image.url.startsWith('http')}
                />
              </a>
            ))
          ) : (
            <div className="detail-image placeholder" aria-hidden="true">
              ✳
            </div>
          )}
        </div>
        <div>
          <p className="eyebrow">{label(product.type)}</p>
          <h1>{product.title}</h1>
          <p className="product-description">{product.description}</p>
          <div className="chips">
            {product.badges?.map((badge) => (
              <span className="chip" key={badge}>
                {label(badge)}
              </span>
            ))}
          </div>
          <ProductOptions
            key={product.id}
            slug={product.slug}
            variants={variants.map(
              ({
                id,
                sku,
                size,
                finish,
                scent,
                pricePaise,
                compareAtPaise,
              }) => ({
                id,
                sku,
                size,
                finish,
                scent,
                pricePaise,
                compareAtPaise,
              }),
            )}
          />
          {product.type === 'live_plant' && (
            <details className="accordion">
              <summary>Plant care &amp; sunlight</summary>
              <p>
                {product.plantCare?.light && (
                  <>
                    Light: {label(product.plantCare.light)}
                    <br />
                  </>
                )}
                {product.plantCare?.water && (
                  <>
                    Water: {label(product.plantCare.water)}
                    <br />
                  </>
                )}
                {product.plantCare?.difficulty && (
                  <>
                    Care: {label(product.plantCare.difficulty)}
                    <br />
                  </>
                )}
                {product.plantCare?.petSafe && 'Pet-safe foliage'}
              </p>
              {product.plantCare?.careGuide &&
                typeof product.plantCare.careGuide === 'object' &&
                product.plantCare.careGuide.status === 'published' && (
                  <Link
                    className="text-link"
                    href={`/care-guides/${product.plantCare.careGuide.slug}`}
                  >
                    Read the care guide →
                  </Link>
                )}
            </details>
          )}
          {product.type === 'candle' && (
            <details className="accordion">
              <summary>Candle details</summary>
              <p>
                {product.candleSpec?.waxType && (
                  <>
                    Wax: {product.candleSpec.waxType}
                    <br />
                  </>
                )}
                {product.candleSpec?.aromaNotes?.length ? (
                  <>
                    Aroma: {product.candleSpec.aromaNotes.join(', ')}
                    <br />
                  </>
                ) : null}
                {product.candleSpec?.burnHours && (
                  <>Burn time: {product.candleSpec.burnHours} hours</>
                )}
              </p>
            </details>
          )}
          <details className="accordion">
            <summary>Shipping &amp; delivery</summary>
            <p>
              {product.shippingClass === 'live_plant_bengaluru'
                ? 'Live plants are delivered only to enabled serviceable PIN codes.'
                : 'This product is eligible for PAN-India delivery.'}{' '}
              Check your PIN above for more information.
            </p>
          </details>
        </div>
      </div>
      {related.docs.some((item) => item.id !== product.id) && (
        <section className="section">
          <p className="eyebrow">Elevate your vignette</p>
          <h2>Explore the Calm Duo</h2>
          <div className="product-grid featured">
            {related.docs
              .filter((item) => item.id !== product.id)
              .slice(0, 3)
              .map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
          </div>
        </section>
      )}
    </main>
  )
}
