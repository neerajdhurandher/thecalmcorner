import Link from 'next/link'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import {
  CouponForm,
  GiftForm,
  QuantityForm,
} from '../../../components/storefront/CartControls'
import {
  CommerceSuggestions,
  CommerceThumbnail,
} from '../../../components/storefront/CommerceSuggestions'
import { Icon } from '../../../components/storefront/Icon'
import {
  ShippingValue,
  WaivablePrice,
} from '../../../components/storefront/ShippingValue'
import { removeCartItem } from '../../../commerce/cart/actions'
import {
  CART_COOKIE_NAME,
  UNAVAILABLE_CART_MESSAGE,
  findCartByToken,
  getCartSnapshot,
  isCartAvailableForChanges,
} from '../../../commerce/cart/service'
import {
  collectionLabel,
  formatPrice,
  variantDescription,
} from '../../../storefront/utils'
import { getStore } from '../../../storefront/catalog'

export const metadata: Metadata = {
  title: 'Your Bag',
  robots: { index: false },
}

export default async function CartPage() {
  const token = (await cookies()).get(CART_COOKIE_NAME)?.value
  const payload = await getStore()
  const cart = token ? await findCartByToken(payload, token) : null
  const snapshot = isCartAvailableForChanges(cart)
    ? await getCartSnapshot(payload, cart)
    : null
  if (
    !snapshot ||
    (!snapshot.itemViews.length && !snapshot.unavailableItems.length)
  ) {
    return (
      <main id="main" className="wrap calm-cart">
        <CartBreadcrumb />
        <section className="empty-cart">
          <div className="commerce-symbol">
            <Icon name="bag" />
          </div>
          <h1>Your Calm Bag</h1>
          <p>Your bag is waiting for something lovely.</p>
          <Link className="button" href="/collections/all">
            Explore the collection <Icon name="arrow" />
          </Link>
        </section>
      </main>
    )
  }

  const {
    itemViews,
    unavailableItems,
    totals,
    freeShippingThresholdPaise,
    couponMessage,
  } = snapshot
  const itemCount = [...itemViews, ...unavailableItems].reduce(
    (count, item) => count + item.quantity,
    0,
  )
  const hasUnavailableItems = unavailableItems.length > 0
  const remaining = Math.max(
    0,
    freeShippingThresholdPaise - (totals.subtotalPaise - totals.discountPaise),
  )
  const percent =
    totals.shippingPaise === 0
      ? 100
      : Math.floor(
          (100 * (freeShippingThresholdPaise - remaining)) /
            freeShippingThresholdPaise,
        )

  return (
    <main id="main">
      <div className="wrap calm-cart">
        <CartBreadcrumb />
        <div className="cart-heading">
          <div className="cart-title">
            <h1>Your Calm Bag</h1>
            <span>
              ({itemCount} {itemCount === 1 ? 'item' : 'items'})
            </span>
          </div>
          {!hasUnavailableItems && (
            <div className="cart-delivery-progress">
              <div className="cart-delivery-copy">
                <Icon name="truck" />
                <span id="free-delivery-label">
                  {totals.shippingPaise === 0
                    ? "You've unlocked complimentary delivery"
                    : `You're ${formatPrice(remaining)} away from complimentary delivery`}
                </span>
                <span aria-hidden="true">{percent}%</span>
              </div>
              <progress
                aria-labelledby="free-delivery-label"
                value={percent}
                max={100}
              />
            </div>
          )}
        </div>
        <div className="cart-layout">
          <section className="cart-items" aria-label="Items in your bag">
            {unavailableItems.map((item) => (
              <article
                className="cart-item cart-item-unavailable"
                key={item.variantId}
              >
                <div className="cart-item-copy">
                  <h2>{item.productTitle}</h2>
                  <p>Currently unavailable</p>
                </div>
                <RemoveItem {...item} />
              </article>
            ))}
            {itemViews.map((item) => (
              <article className="cart-item" key={item.variantId}>
                <Link
                  href={`/products/${item.slug}`}
                  className="cart-item-image"
                  aria-label={`View ${item.productTitle}`}
                >
                  <CommerceThumbnail
                    src={item.imageUrl}
                    sizes="(max-width: 760px) 72px, 132px"
                  />
                </Link>
                <div className="cart-item-copy">
                  <p className="eyebrow">{collectionLabel[item.productType]}</p>
                  <Link href={`/products/${item.slug}`}>
                    <h2>{item.productTitle}</h2>
                  </Link>
                  <p>
                    {variantDescription(item)}
                    {item.quantity > 1 &&
                      ` · ${formatPrice(item.unitPricePaise)} each`}
                  </p>
                </div>
                <strong className="cart-item-price">
                  {formatPrice(item.lineTotalPaise)}
                </strong>
                <div className="cart-item-quantity">
                  <QuantityForm
                    variantId={item.variantId}
                    quantity={item.quantity}
                    productTitle={item.productTitle}
                  />
                </div>
                <RemoveItem {...item} />
              </article>
            ))}
            {!hasUnavailableItems && (
              <GiftForm
                enabled={Boolean(snapshot.cart.giftEnabled)}
                recipient={snapshot.cart.giftRecipient}
                message={snapshot.cart.giftMessage}
                pricePaise={snapshot.giftNote.pricePaise}
                chargePaise={snapshot.giftNote.chargePaise}
              />
            )}
          </section>
          <aside
            className="calm-cart-summary"
            aria-labelledby="cart-summary-title"
          >
            <div className="cart-summary-heading">
              <h2 id="cart-summary-title">Order Summary</h2>
              <span>INR ₹</span>
            </div>
            {hasUnavailableItems ? (
              <p className="form-message error" role="status">
                {UNAVAILABLE_CART_MESSAGE}
              </p>
            ) : (
              <>
                <dl className="totals">
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{formatPrice(totals.subtotalPaise)}</dd>
                  </div>
                  {totals.discountPaise > 0 && (
                    <div>
                      <dt>Discount</dt>
                      <dd>−{formatPrice(totals.discountPaise)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Delivery</dt>
                    <ShippingValue
                      shippingPaise={totals.shippingPaise}
                      shippingFeePaise={snapshot.shippingFeePaise}
                    />
                  </div>
                  {snapshot.cart.giftEnabled && (
                    <div>
                      <dt>Gift note</dt>
                      <WaivablePrice
                        chargePaise={totals.giftNotePaise}
                        regularPaise={snapshot.giftNote.pricePaise}
                      />
                    </div>
                  )}
                  <div className="total">
                    <dt>Total</dt>
                    <dd>{formatPrice(totals.totalPaise)}</dd>
                  </div>
                </dl>
                {couponMessage && (
                  <p className="form-message error" role="status">
                    {couponMessage}
                  </p>
                )}
                <CouponForm initialCode={snapshot.cart.couponCode ?? ''} />
                <Link
                  className="button full-width cart-checkout-button"
                  href="/checkout"
                >
                  Proceed to Checkout <Icon name="arrow" />
                </Link>
                <ul className="cart-benefits">
                  <li>
                    <Icon name="gift" /> Handwritten gift notes
                  </li>
                  <li>
                    <Icon name="leaf" /> Local live plant delivery
                  </li>
                  <li>
                    <Icon name="truck" /> Candles ship PAN India
                  </li>
                </ul>
              </>
            )}
          </aside>
        </div>
      </div>
      <CommerceSuggestions
        kind="cart"
        excludeIds={itemViews.map((item) => item.productId)}
      />
    </main>
  )
}

function RemoveItem({
  variantId,
  productTitle,
}: {
  variantId: number
  productTitle: string
}) {
  return (
    <form action={removeCartItem} className="cart-item-remove">
      <input type="hidden" name="variantId" value={variantId} />
      <button type="submit" aria-label={`Remove ${productTitle}`}>
        <Icon name="trash" /> Remove
      </button>
    </form>
  )
}

function CartBreadcrumb() {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link href="/">Home</Link> / <span aria-current="page">Your Cart</span>
    </nav>
  )
}
