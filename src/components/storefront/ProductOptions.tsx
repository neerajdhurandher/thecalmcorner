'use client'

import { useActionState, useState } from 'react'
import { checkProductDelivery } from '../../app/(storefront)/products/actions'
import { formatPrice } from '../../storefront/utils'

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
  const [delivery, action, pending] = useActionState(checkProductDelivery, {
    ok: false,
    message: '',
  })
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
      <form action={action} className="delivery-check">
        <label htmlFor="pincode">Check PIN code delivery</label>
        <input type="hidden" name="product" value={slug} />
        <div>
          <input
            id="pincode"
            name="pincode"
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            required
            placeholder="e.g. 560001"
          />
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Checking…' : 'Check'}
          </button>
        </div>
        <p role="status" aria-live="polite">
          {delivery.message}
        </p>
      </form>
      <div className="purchase-notice">
        <strong>Shopping is not yet available.</strong>
        <p>Bag, gift options and checkout are being prepared.</p>
      </div>
      <button className="button full-width" type="button" disabled>
        Add to bag
      </button>
    </div>
  )
}
