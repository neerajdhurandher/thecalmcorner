'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { PINCODE_PATTERN } from '../../../catalog/rules'
import { CheckoutError, createCheckout } from '../../../commerce/checkout'
import { ReservationError } from '../../../commerce/inventory/reservations'
import {
  CART_COOKIE_NAME,
  ORDER_COOKIE_PREFIX,
} from '../../../commerce/cart/service'
import { getStore } from '../../../storefront/catalog'

const requiredText = (message: string, maxLength: number) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(maxLength, `Use ${maxLength} characters or fewer.`)

const emailMessage = 'Enter a valid email address.'
const phoneMessage = 'Enter 10 to 15 digits, with an optional leading +.'
const pinMessage = 'Enter a valid 6-digit Indian PIN code.'
const addressSchema = z.object({
  email: requiredText(emailMessage, 254).pipe(z.email(emailMessage)),
  recipient: requiredText('Enter your full name.', 100),
  phone: z
    .string({ error: phoneMessage })
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, phoneMessage),
  addressLine1: requiredText('Enter your delivery address.', 200),
  addressLine2: z
    .string({ error: 'Enter the apartment or suite as text.' })
    .trim()
    .max(200, 'Use 200 characters or fewer.')
    .optional(),
  city: requiredText('Enter your city.', 100),
  state: requiredText('Enter your state.', 100),
  pincode: z
    .string({ error: pinMessage })
    .trim()
    .regex(PINCODE_PATTERN, pinMessage),
})

export type CheckoutFieldName = keyof z.input<typeof addressSchema>
export type CheckoutFormState = {
  message: string
  fieldErrors?: Partial<Record<CheckoutFieldName, string[]>>
}

export async function beginCheckout(
  _previous: CheckoutFormState,
  formData: FormData,
): Promise<CheckoutFormState> {
  const parsed = addressSchema.safeParse({
    email: formData.get('email'),
    recipient: formData.get('recipient'),
    phone: formData.get('phone'),
    addressLine1: formData.get('addressLine1'),
    addressLine2: formData.get('addressLine2') || undefined,
    city: formData.get('city'),
    state: formData.get('state'),
    pincode: formData.get('pincode'),
  })
  if (!parsed.success) {
    return {
      message: 'Check the highlighted fields and try again.',
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const cookieStore = await cookies()
  const token = cookieStore.get(CART_COOKIE_NAME)?.value
  if (!token) {
    return { message: 'Your bag is empty or has expired.' }
  }
  const payload = await getStore()
  try {
    const result = await createCheckout(payload, token, parsed.data)
    cookieStore.set(
      `${ORDER_COOKIE_PREFIX}${result.orderNumber}`,
      result.accessToken,
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      },
    )
    revalidatePath('/cart')
    redirect(`/order/${result.orderNumber}/confirmation`)
  } catch (error) {
    if (
      error instanceof CheckoutError &&
      error.code === 'delivery_unavailable'
    ) {
      return {
        message: 'Check the delivery PIN code and try again.',
        fieldErrors: { pincode: [error.message] },
      }
    }
    if (error instanceof CheckoutError || error instanceof ReservationError) {
      return { message: error.message }
    }
    throw error
  }
}
