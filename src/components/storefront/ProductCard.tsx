import Image from 'next/image'
import Link from 'next/link'
import type { Product } from '../../payload-types'
import { formatPrice, label, productImage } from '../../storefront/utils'

export function ProductCard({
  product,
  showViewButton = false,
}: {
  product: Product
  showViewButton?: boolean
}) {
  const image = productImage(product)
  const productHref = `/products/${product.slug}`
  const price =
    product.minPricePaise != null ? (
      <p className="price">From {formatPrice(product.minPricePaise)}</p>
    ) : null

  return (
    <article
      className={`product-card${showViewButton ? ' product-card-with-view' : ''}`}
    >
      <Link
        href={productHref}
        className="product-image"
        aria-label={`View ${product.title}`}
      >
        {image?.url ? (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes="(max-width: 700px) 50vw, (max-width: 1023px) 33vw, 25vw"
            unoptimized={image.url.startsWith('http')}
          />
        ) : (
          <span aria-hidden="true">✳</span>
        )}
        {product.badges?.[0] && (
          <span className="badge">{label(product.badges[0])}</span>
        )}
      </Link>
      <div className="product-copy">
        <p className="eyebrow">{label(product.type)}</p>
        <h3>
          <Link href={productHref}>{product.title}</Link>
        </h3>
        {showViewButton ? (
          <div className="product-card-actions">
            {price}
            <Link
              href={productHref}
              className="button product-card-view"
              aria-label={`View ${product.title} details`}
            >
              View
            </Link>
          </div>
        ) : (
          price
        )}
      </div>
    </article>
  )
}
