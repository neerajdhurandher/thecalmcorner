import Image from 'next/image'
import Link from 'next/link'
import { getStore } from '../../storefront/catalog'
import {
  collectionLabel,
  formatPrice,
  productImage,
} from '../../storefront/utils'
import { Icon } from './Icon'
import { AddToBagForm } from './CartControls'

export function CommerceThumbnail({
  src,
  sizes,
}: {
  src?: string | null
  sizes: string
}) {
  return (
    <span className="commerce-thumbnail">
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          unoptimized={src.startsWith('http')}
        />
      ) : (
        <Icon name="leaf" />
      )}
    </span>
  )
}

export async function CommerceSuggestions({
  kind,
  excludeIds,
}: {
  kind: 'cart' | 'order'
  excludeIds: number[]
}) {
  const isCart = kind === 'cart'
  const payload = await getStore()
  const { docs: products } = await payload.find({
    collection: 'products',
    where: {
      and: [
        { status: { equals: 'published' } },
        { minPricePaise: { exists: true } },
        {
          or: [
            { type: { not_equals: 'bundle' } },
            { 'bundleConfig.discountValue': { exists: true } },
          ],
        },
        ...(excludeIds.length ? [{ id: { not_in: excludeIds } }] : []),
      ],
    },
    sort: '-createdAt',
    limit: isCart ? 2 : 4,
    depth: 1,
    overrideAccess: false,
  })
  if (!products.length) return null

  const { docs: variants } = await payload.find({
    collection: 'variants',
    where: {
      and: [
        { product: { in: products.map(({ id }) => id) } },
        { active: { equals: true } },
      ],
    },
    depth: 0,
    pagination: false,
    overrideAccess: false,
  })

  return (
    <section
      className={`commerce-pairings commerce-pairings-${kind}`}
      aria-labelledby="pairings-title"
    >
      <div className="wrap">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              {isCart ? 'Curated add-ons' : 'Curated pairings'}
            </p>
            <h2 id="pairings-title">
              {isCart
                ? 'Pair With Your Ritual'
                : 'Continue Shopping — Curated Suggestions for Your Space'}
            </h2>
          </div>
          <Link className="commerce-link" href="/collections/all">
            {isCart ? 'Explore all rituals' : 'View all rituals'}{' '}
            <Icon name="arrow" />
          </Link>
        </div>
        <div className="commerce-pairings-grid">
          {products.map((product) => {
            const href = `/products/${product.slug}`
            const options = variants.filter(
              ({ product: parent }) => parent === product.id,
            )
            const quickAdd =
              product.type !== 'bundle' && options.length === 1
                ? options[0]
                : null
            return (
              <article className="commerce-pairing" key={product.id}>
                <Link
                  href={href}
                  className="commerce-pairing-image"
                  aria-label={`View ${product.title}`}
                >
                  <CommerceThumbnail
                    src={productImage(product)?.url}
                    sizes={isCart ? '96px' : '(max-width: 760px) 50vw, 25vw'}
                  />
                </Link>
                <div className="commerce-pairing-copy">
                  <p className="eyebrow">{collectionLabel[product.type]}</p>
                  <h3>
                    <Link href={href}>{product.title}</Link>
                  </h3>
                  {product.minPricePaise != null && (
                    <p>
                      {!quickAdd && 'From '}
                      {formatPrice(product.minPricePaise)}
                    </p>
                  )}
                  {quickAdd ? (
                    <AddToBagForm
                      variantId={quickAdd.id}
                      buttonClass="button commerce-secondary"
                      accessibleLabel={`Add ${product.title} to bag`}
                      label={isCart ? '+ Add' : 'Add to Bag'}
                    />
                  ) : (
                    <Link
                      className="button commerce-secondary"
                      href={href}
                      aria-label={`View options for ${product.title}`}
                    >
                      View options
                    </Link>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
