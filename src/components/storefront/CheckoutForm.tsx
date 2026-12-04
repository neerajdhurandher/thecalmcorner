'use client'

import {
  type ComponentPropsWithoutRef,
  useActionState,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  beginCheckout,
  type CheckoutFieldName,
} from '../../app/(storefront)/checkout/actions'

export function CheckoutForm() {
  const [state, action, pending] = useActionState(beginCheckout, {
    message: '',
  })
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set())
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.fieldErrors) {
      form.current
        ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus()
    }
  }, [state])

  function feedback(name: CheckoutFieldName) {
    return {
      name,
      error:
        pending || edited.has(name)
          ? undefined
          : state.fieldErrors?.[name]?.[0],
      onEdit: () =>
        setEdited((fields) =>
          fields.has(name) ? fields : new Set([...fields, name]),
        ),
    }
  }

  const showMessage =
    state.message &&
    !pending &&
    (!state.fieldErrors ||
      Object.keys(state.fieldErrors).some((name) => !edited.has(name)))

  return (
    <form
      action={action}
      className="checkout-form"
      noValidate
      onSubmit={() => setEdited(new Set())}
      ref={form}
    >
      <h2>Delivery details</h2>
      <CheckoutField
        {...feedback('email')}
        label="Email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
      />
      <CheckoutField
        {...feedback('recipient')}
        label="Full name"
        autoComplete="name"
        required
        maxLength={100}
      />
      <CheckoutField
        {...feedback('phone')}
        label="Phone"
        type="tel"
        autoComplete="tel"
        required
      />
      <CheckoutField
        {...feedback('addressLine1')}
        label="Address"
        autoComplete="address-line1"
        required
        maxLength={200}
      />
      <CheckoutField
        {...feedback('addressLine2')}
        label="Apartment, suite, etc. (optional)"
        autoComplete="address-line2"
        maxLength={200}
      />
      <div className="checkout-address-grid">
        <CheckoutField
          {...feedback('city')}
          label="City"
          autoComplete="address-level2"
          required
          maxLength={100}
        />
        <CheckoutField
          {...feedback('state')}
          label="State"
          autoComplete="address-level1"
          required
          maxLength={100}
        />
      </div>
      <CheckoutField
        {...feedback('pincode')}
        label="PIN code"
        inputMode="numeric"
        autoComplete="postal-code"
        required
      />
      {showMessage && (
        <p className="form-message error" role="status">
          {state.message}
        </p>
      )}
      <button className="button full-width" type="submit" disabled={pending}>
        {pending ? 'Preparing secure payment…' : 'Continue to payment'}
      </button>
      <p className="checkout-payment-note">
        Online payment only. Payment is simulated in this development
        environment; real payments are not enabled.
      </p>
    </form>
  )
}

function CheckoutField({
  name,
  label,
  error,
  onEdit,
  ...inputProps
}: Pick<
  ComponentPropsWithoutRef<'input'>,
  'type' | 'autoComplete' | 'required' | 'maxLength' | 'inputMode'
> & {
  name: CheckoutFieldName
  label: string
  error?: string
  onEdit: () => void
}) {
  const id = `checkout-${name}`
  const [value, setValue] = useState('')

  return (
    <div className="checkout-field">
      <label htmlFor={id}>{label}</label>
      <input
        {...inputProps}
        id={id}
        name={name}
        value={value}
        onChange={(event) => {
          setValue(event.target.value)
          onEdit()
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="form-message error">
          {error}
        </p>
      )}
    </div>
  )
}
