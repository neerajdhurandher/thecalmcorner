import Link from 'next/link'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { CheckoutForm } from '../../../components/storefront/CheckoutForm'
import {
  ShippingValue,
  WaivablePrice,
} from '../../../components/storefront/ShippingValue'
import {
  CART_COOKIE_NAME,
  UNAVAILABLE_CART_MESSAGE,
  findCartByToken,
  getCartSnapshot,
  isCartAvailableForChanges,
} from '../../../commerce/cart/service'
import { formatPrice } from '../../../storefront/utils'
import { getStore } from '../../../storefront/catalog'

export const metadata: Metadata = {
  title: 'Checkout',
  robots: { index: false },
}

export default async function CheckoutPage() {
  const token = (await cookies()).get(CART_COOKIE_NAME)?.value
  const payload = await getStore()
  const cart = token ? await findCartByToken(payload, token) : null
  const snapshot = isCartAvailableForChanges(cart)
    ? await getCartSnapshot(payload, cart)
    : null
  if (snapshot?.unavailableItems.length) {
    return (
      <main id="main" className="wrap section center narrow">
        <h1>Review your bag</h1>
        <p>{UNAVAILABLE_CART_MESSAGE}</p>
        <Link className="button" href="/cart">
          Back to bag
        </Link>
      </main>
    )
  }
  if (!snapshot?.itemViews.length) {
    return (
      <main id="main" className="wrap section center narrow">
        <p className="eyebrow">Checkout</p>
        <h1>Your bag is empty</h1>
        <p>Add a little something before you continue.</p>
        <Link className="button" href="/collections/all">
          Explore the collection
        </Link>
      </main>
    )
  }

  return (
    <main id="main" className="wrap section">
      <p className="eyebrow">A few details, then your ritual is on its way</p>
      <h1>Checkout</h1>
      {process.env.NODE_ENV === 'production' ? (
        <div className="checkout-disabled" role="status">
          <h2>Online payments are not configured yet.</h2>
          <p>
            Checkout will be available after a production payment provider has
            been selected and configured.
          </p>
        </div>
      ) : (
        <div className="checkout-layout">
          <CheckoutForm />
          <aside className="cart-summary checkout-summary">
            <h2>Order summary</h2>
            {snapshot.itemViews.map((item) => (
              <div className="checkout-line" key={item.variantId}>
                <span>
                  {item.productTitle} × {item.quantity}
                </span>
                <strong>{formatPrice(item.lineTotalPaise)}</strong>
              </div>
            ))}
            <dl className="totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatPrice(snapshot.totals.subtotalPaise)}</dd>
              </div>
              {snapshot.totals.discountPaise > 0 && (
                <div>
                  <dt>Discount</dt>
                  <dd>−{formatPrice(snapshot.totals.discountPaise)}</dd>
                </div>
              )}
              <div>
                <dt>Shipping</dt>
                <ShippingValue
                  shippingPaise={snapshot.totals.shippingPaise}
                  shippingFeePaise={snapshot.shippingFeePaise}
                />
              </div>
              {snapshot.cart.giftEnabled && (
                <div>
                  <dt>Gift note</dt>
                  <WaivablePrice
                    chargePaise={snapshot.totals.giftNotePaise}
                    regularPaise={snapshot.giftNote.pricePaise}
                  />
                </div>
              )}
              <div className="total">
                <dt>Total</dt>
                <dd>{formatPrice(snapshot.totals.totalPaise)}</dd>
              </div>
            </dl>
            <p className="checkout-payment-note">
              Prices are final. GST calculation is not included in this MVP.
            </p>
            <Link className="text-link" href="/cart">
              Back to bag
            </Link>
          </aside>
        </div>
      )}
    </main>
  )
}
