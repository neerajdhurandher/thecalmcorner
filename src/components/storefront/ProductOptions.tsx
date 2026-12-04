'use client'

import { useActionState, useState } from 'react'
import { checkProductDelivery } from '../../app/(storefront)/products/actions'
import { formatPrice } from '../../storefront/utils'
import { AddToBagForm } from './CartControls'

type Option = {
  id: number
  sku: string
  size?: string | null
  finish?: string | null
  scent?: string | null
  pricePaise: number
  compareAtPaise?: number | null
}

export function ProductOptions({
  slug,
  variants,
}: {
  slug: string
  variants: Option[]
}) {
  const [selectedId, setSelectedId] = useState(variants[0]?.id)
  const selected = variants.find((variant) => variant.id === selectedId)
  const [pincode, setPincode] = useState('')
  const [delivery, action, pending] = useActionState(
    async (
      previous: { ok: boolean; message: string; pincode: string },
      formData: FormData,
    ) => ({
      ...(await checkProductDelivery(previous, formData)),
      pincode: String(formData.get('pincode') ?? ''),
    }),
    { ok: false, message: '', pincode: '' },
  )
  const showDelivery =
    !pending && delivery.message !== '' && delivery.pincode === pincode
  const deliveryState = showDelivery
    ? delivery.ok
      ? 'success'
      : 'error'
    : undefined
  return (
    <div className="purchase-panel">
      {selected ? (
        <>
          <p className="detail-price">
            {formatPrice(selected.pricePaise)}{' '}
            {selected.compareAtPaise != null &&
              selected.compareAtPaise > selected.pricePaise && (
                <del>{formatPrice(selected.compareAtPaise)}</del>
              )}
          </p>
          <label htmlFor="variant">Choose an option</label>
          <select
            id="variant"
            value={selected.id}
            onChange={(event) => setSelectedId(Number(event.target.value))}
          >
            {variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {[variant.size, variant.finish, variant.scent]
                  .filter(Boolean)
                  .join(' · ') || variant.sku}{' '}
                — {formatPrice(variant.pricePaise)}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p>Product options are currently unavailable.</p>
      )}
      <form
        action={action}
        className="delivery-check"
        data-state={deliveryState}
      >
        <label htmlFor="pincode">Check PIN code delivery</label>
        <input type="hidden" name="product" value={slug} />
        <div>
          <span className="delivery-input">
            <input
              id="pincode"
              name="pincode"
              inputMode="numeric"
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              required
              placeholder="e.g. 560001"
              value={pincode}
              onChange={(event) => setPincode(event.target.value)}
              aria-describedby="delivery-message"
              aria-invalid={deliveryState === 'error' ? true : undefined}
            />
            {showDelivery && (
              <svg
                className="delivery-indicator"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d={delivery.ok ? 'm8 12 3 3 5-6' : 'm9 9 6 6m0-6-6 6'} />
              </svg>
            )}
          </span>
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Checking…' : 'Check'}
          </button>
        </div>
        <p
          id="delivery-message"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {showDelivery && (
            <>
              <strong>
                {delivery.ok
                  ? 'Good news! We deliver to your PIN code.'
                  : 'Sorry, delivery is unavailable.'}
              </strong>{' '}
              {delivery.message}
            </>
          )}
        </p>
      </form>
      {selected && <AddToBagForm key={selected.id} variantId={selected.id} />}
    </div>
  )
}
