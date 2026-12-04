import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import {
  CommerceSuggestions,
  CommerceThumbnail,
} from '../../../../../components/storefront/CommerceSuggestions'
import { Icon } from '../../../../../components/storefront/Icon'
import { WaivablePrice } from '../../../../../components/storefront/ShippingValue'
import { getOrderForAccess } from '../../../../../commerce/checkout'
import {
  ORDER_COOKIE_PREFIX,
  relationId,
} from '../../../../../commerce/cart/service'
import {
  formatPrice,
  label,
  productImage,
  variantDescription,
} from '../../../../../storefront/utils'
import { getStore } from '../../../../../storefront/catalog'
import { cancelPendingCheckout, simulateMockPayment } from './actions'

export const metadata: Metadata = {
  title: 'Order confirmation',
  robots: { index: false },
}

function trackingLink(value?: string | null) {
  const url = value ? URL.parse(value) : null
  return url && ['http:', 'https:'].includes(url.protocol) ? url.href : null
}

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>
}) {
  const { orderNumber } = await params
  const token = (await cookies()).get(
    `${ORDER_COOKIE_PREFIX}${orderNumber}`,
  )?.value
  const payload = await getStore()
  const order = token
    ? await getOrderForAccess(payload, orderNumber, token)
    : null
  if (!order) notFound()

  const pending = order.status === 'pending_payment'
  const paid =
    order.paymentStatus === 'paid' ||
    order.paymentStatus === 'partially_refunded'
  const canRetry =
    order.status === 'cancelled' || order.status === 'payment_failed'
  const tracking = order.tracking
  const trackingUrl = paid ? trackingLink(tracking?.trackingUrl) : null
  const itemCount = order.items.reduce(
    (count, item) => count + item.quantity,
    0,
  )
  const productIds = [
    ...new Set(
      order.items.flatMap(({ variant }) =>
        typeof variant === 'object' && variant?.product
          ? [relationId(variant.product)]
          : [],
      ),
    ),
  ]
  const products = productIds.length
    ? (
        await payload.find({
          collection: 'products',
          where: { id: { in: productIds } },
          depth: 1,
          pagination: false,
          overrideAccess: false,
        })
      ).docs
    : []
  const productsById = new Map(products.map((product) => [product.id, product]))
  const heading = paid
    ? 'Thank You for Inviting Calm In.'
    : pending
      ? 'Your order is reserved.'
      : order.status === 'cancelled'
        ? 'Your order was cancelled.'
        : order.status === 'payment_failed'
          ? 'Payment was not completed.'
          : 'Your order details'

  return (
    <main id="main">
      <div className="wrap order-placed">
        <article className="order-confirmation" aria-labelledby="order-heading">
          <header className="order-intro">
            <div className="commerce-symbol">
              <Icon
                name={
                  paid
                    ? 'check'
                    : pending
                      ? 'clock'
                      : canRetry
                        ? 'close'
                        : 'bag'
                }
              />
            </div>
            <p className="eyebrow">
              {paid ? 'Order confirmed' : label(order.status)} · #
              {order.orderNumber}
            </p>
            <h1 id="order-heading">{heading}</h1>
            {paid && (
              <p>
                Your little green and glow are being lovingly prepared in our
                Bengaluru studio.{' '}
                {order.confirmationEmailSentAt
                  ? 'A confirmation email was sent to '
                  : 'A confirmation email will be sent to '}
                {order.email}.
              </p>
            )}
            {canRetry && (
              <p>
                Your reservation was released. You can review your bag and try
                again.
              </p>
            )}
          </header>
          {pending && (
            <div className="mock-payment-panel">
              <p>
                We&apos;ve reserved your items for 30 minutes.{' '}
                {process.env.NODE_ENV !== 'production' &&
                  'Choose a development payment result below. No real payment will be made.'}
              </p>
              {process.env.NODE_ENV !== 'production' && (
                <div className="mock-payment-actions">
                  <form action={simulateMockPayment}>
                    <input
                      type="hidden"
                      name="orderNumber"
                      value={order.orderNumber}
                    />
                    <input type="hidden" name="outcome" value="paid" />
                    <button className="button" type="submit">
                      Simulate successful payment
                    </button>
                  </form>
                  <form action={simulateMockPayment}>
                    <input
                      type="hidden"
                      name="orderNumber"
                      value={order.orderNumber}
                    />
                    <input type="hidden" name="outcome" value="failed" />
                    <button className="button commerce-secondary" type="submit">
                      Simulate failed payment
                    </button>
                  </form>
                  <form action={cancelPendingCheckout}>
                    <input
                      type="hidden"
                      name="orderNumber"
                      value={order.orderNumber}
                    />
                    <button className="text-link" type="submit">
                      Cancel this order
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
          <div className="order-receipt" id="order-delivery">
            <dl
              className="order-facts"
              aria-label="Delivery and payment details"
            >
              <div>
                <Icon name="truck" />
                <dt>Delivery</dt>
                <dd>
                  {canRetry
                    ? 'This order will not be shipped.'
                    : pending
                      ? 'Delivery will be arranged once payment is completed.'
                      : tracking?.trackingNumber
                        ? `${tracking.carrier ? `${tracking.carrier} · ` : ''}${tracking.trackingNumber}`
                        : tracking?.shippedAt
                          ? 'Your order has shipped.'
                          : 'Delivery details will be shared when your order ships.'}
                </dd>
              </div>
              <div>
                <Icon name="pin" />
                <dt>Shipping Address</dt>
                <dd>
                  {order.recipient}
                  <br />
                  {order.addressLine1}
                  <br />
                  {order.addressLine2 && (
                    <>
                      {order.addressLine2}
                      <br />
                    </>
                  )}
                  {order.city}, {order.state} {order.pincode}
                </dd>
              </div>
              <div>
                <Icon name="shield" />
                <dt>Payment</dt>
                <dd>
                  <span className="order-payment-status">
                    {order.status === 'cancelled'
                      ? 'Not charged'
                      : label(order.paymentStatus)}
                  </span>
                  {paid &&
                    order.paymentId &&
                    order.paymentProvider === 'mock' &&
                    ' (simulated)'}
                  {' · '}
                  {formatPrice(order.totalPaise)}
                </dd>
              </div>
            </dl>
            <section
              className="order-items"
              aria-labelledby="order-items-title"
            >
              <h2 id="order-items-title">Your Curated Rituals ({itemCount})</h2>
              <ul>
                {order.items.map((item) => {
                  const variant =
                    typeof item.variant === 'object' ? item.variant : null
                  const product = variant?.product
                    ? productsById.get(relationId(variant.product))
                    : undefined
                  return (
                    <li key={item.id ?? item.sku}>
                      <CommerceThumbnail
                        src={product ? productImage(product)?.url : null}
                        sizes="56px"
                      />
                      <div>
                        <strong>{item.productTitle}</strong>
                        <small>
                          {variant ? variantDescription(variant) : item.sku} ·
                          Qty {item.quantity}
                        </small>
                      </div>
                      <strong>
                        {formatPrice(
                          item.unitPricePaise * item.quantity -
                            item.lineDiscountPaise,
                        )}
                      </strong>
                    </li>
                  )
                })}
              </ul>
              <dl className="totals">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatPrice(order.subtotalPaise)}</dd>
                </div>
                {order.discountPaise > 0 && (
                  <div>
                    <dt>Discount</dt>
                    <dd>−{formatPrice(order.discountPaise)}</dd>
                  </div>
                )}
                <div>
                  <dt>Delivery</dt>
                  <dd>
                    {order.shippingPaise
                      ? formatPrice(order.shippingPaise)
                      : 'Complimentary'}
                  </dd>
                </div>
                {(order.giftEnabled || order.giftNotePaise > 0) && (
                  <div>
                    <dt>Gift note</dt>
                    <WaivablePrice
                      chargePaise={order.giftNotePaise}
                      regularPaise={order.giftNoteRegularPaise ?? 0}
                    />
                  </div>
                )}
                <div className="total">
                  <dt>Total</dt>
                  <dd>{formatPrice(order.totalPaise)}</dd>
                </div>
              </dl>
            </section>
          </div>
          <div className="order-next-actions">
            {trackingUrl ? (
              <a className="button" href={trackingUrl} rel="noreferrer">
                Track Your Order
              </a>
            ) : paid ? (
              <a className="button" href="#order-delivery">
                View Delivery Details
              </a>
            ) : canRetry ? (
              <Link className="button" href="/cart">
                Return to Your Bag
              </Link>
            ) : null}
            <Link className="button commerce-secondary" href="/collections/all">
              Continue Shopping
            </Link>
          </div>
        </article>
      </div>
      {paid && <CommerceSuggestions kind="order" excludeIds={productIds} />}
    </main>
  )
}
