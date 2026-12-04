'use client'

import { startTransition, useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import {
  addToCart,
  applyCartCoupon,
  updateCartGift,
  updateCartQuantity,
} from '../../commerce/cart/actions'
import { WaivablePrice } from './ShippingValue'

export function AddToBagForm({
  variantId,
  label = 'Add to bag',
  accessibleLabel,
  buttonClass = 'button full-width',
}: {
  variantId: number
  label?: string
  accessibleLabel?: string
  buttonClass?: string
}) {
  const [state, action, pending] = useActionState(addToCart, {
    ok: false,
    message: '',
  })
  return (
    <form action={action}>
      <input type="hidden" name="variantId" value={variantId} />
      <button
        className={buttonClass}
        type="submit"
        disabled={pending}
        aria-label={accessibleLabel}
      >
        {pending ? 'Adding…' : label}
      </button>
      {state.message && (
        <p className="form-message error" role="status">
          {state.message}
        </p>
      )}
    </form>
  )
}

export function CouponForm({ initialCode = '' }: { initialCode?: string }) {
  const [state, action, pending] = useActionState(applyCartCoupon, {
    ok: false,
    message: '',
  })
  return (
    <form action={action} className="cart-coupon">
      <div>
        <input
          aria-label="Promo code"
          name="couponCode"
          defaultValue={initialCode}
          placeholder="Promo code"
          maxLength={32}
          autoComplete="off"
        />
        <button
          className="button commerce-secondary"
          type="submit"
          disabled={pending}
        >
          {pending ? 'Applying…' : initialCode ? 'Update' : 'Apply'}
        </button>
      </div>
      <p
        className={`form-message ${state.ok ? 'success' : 'error'}`}
        role="status"
      >
        {state.message}
      </p>
    </form>
  )
}

export function GiftForm({
  enabled,
  recipient,
  message,
  pricePaise,
  chargePaise,
}: {
  enabled: boolean
  recipient?: string | null
  message?: string | null
  pricePaise: number
  chargePaise: number
}) {
  const [state, action, pending] = useActionState(updateCartGift, {
    ok: false,
    message: '',
  })
  const [includeNote, setIncludeNote] = useState(enabled)
  const [name, setName] = useState(recipient ?? '')
  const [note, setNote] = useState(message ?? '')
  return (
    <form
      className="cart-gift"
      onSubmit={(event) => {
        // Submit manually so React does not reset the form and untick the saved note.
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        startTransition(() => action(formData))
      }}
    >
      <label className="cart-gift-toggle">
        <input
          type="checkbox"
          name="giftEnabled"
          checked={includeNote}
          onChange={(event) => setIncludeNote(event.target.checked)}
        />
        Include a handwritten seed-paper gift note
        <WaivablePrice
          as="span"
          chargePaise={chargePaise}
          regularPaise={pricePaise}
        />
      </label>
      {includeNote && (
        <div className="cart-gift-fields">
          <label htmlFor="gift-recipient">Recipient name</label>
          <input
            id="gift-recipient"
            name="giftRecipient"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
          />
          <label htmlFor="gift-message">
            Your message (up to 200 characters)
          </label>
          <textarea
            id="gift-message"
            name="giftMessage"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Write a warm, personal note for your recipient..."
            maxLength={200}
            rows={3}
          />
        </div>
      )}
      {(includeNote || enabled) && (
        <button
          className={`button commerce-secondary${
            includeNote && name.trim() && note.trim() ? ' gift-ready' : ''
          }`}
          type="submit"
          disabled={pending}
        >
          {!includeNote
            ? pending
              ? 'Removing…'
              : 'Remove gift note'
            : pending
              ? enabled
                ? 'Updating…'
                : 'Adding…'
              : enabled
                ? 'Update gift note'
                : 'Add gift note'}
        </button>
      )}
      <p
        className={`form-message ${state.ok ? 'success' : 'error'}`}
        role="status"
      >
        {state.message}
      </p>
    </form>
  )
}

export function QuantityForm({
  variantId,
  quantity,
  productTitle,
}: {
  variantId: number
  quantity: number
  productTitle: string
}) {
  return (
    <form
      action={updateCartQuantity}
      className="cart-quantity"
      aria-label={`Quantity for ${productTitle}`}
    >
      <input type="hidden" name="variantId" value={variantId} />
      <QuantityStepper quantity={quantity} productTitle={productTitle} />
    </form>
  )
}

function QuantityStepper({
  quantity,
  productTitle,
}: {
  quantity: number
  productTitle: string
}) {
  const { pending } = useFormStatus()
  return (
    <>
      <button
        type="submit"
        name="quantity"
        value={quantity - 1}
        disabled={pending || quantity === 1}
        aria-label={`Decrease quantity for ${productTitle}`}
      >
        −
      </button>
      <output aria-label={`Quantity for ${productTitle}`}>{quantity}</output>
      <button
        type="submit"
        name="quantity"
        value={quantity + 1}
        disabled={pending || quantity === 20}
        aria-label={`Increase quantity for ${productTitle}`}
      >
        +
      </button>
    </>
  )
}
