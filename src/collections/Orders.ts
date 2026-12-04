import type { Access, CollectionConfig, Endpoint } from 'payload'
import { hasRole, isStaff } from '../access/roles'
import { integerField, paiseField } from '../fields/common'
import { auditChange } from '../hooks/audit'
import {
  fulfillOrder,
  ReservationError,
} from '../commerce/inventory/reservations'

const never = () => false
const manageOrders: Access = ({ req }) =>
  hasRole(req.user, ['owner', 'manager', 'fulfilment'])
const orderStatuses = [
  'pending_payment',
  'paid',
  'processing',
  'fulfilled',
  'cancelled',
  'payment_failed',
] as const

const fulfillmentEndpoint: Endpoint = {
  path: '/:id/fulfill',
  method: 'post',
  handler: async (req) => {
    if (!hasRole(req.user, ['owner', 'manager', 'fulfilment'])) {
      return Response.json({ error: 'Not allowed.' }, { status: 403 })
    }
    const id = Number(req.routeParams?.id)
    if (!Number.isSafeInteger(id) || id < 1) {
      return Response.json({ error: 'Invalid order ID.' }, { status: 400 })
    }
    try {
      const order = await fulfillOrder(req.payload, id)
      return Response.json({
        orderNumber: order.orderNumber,
        status: order.status,
      })
    } catch (error) {
      if (error instanceof ReservationError) {
        return Response.json({ error: error.message }, { status: 409 })
      }
      throw error
    }
  },
}

export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    group: 'Sales',
    useAsTitle: 'orderNumber',
    defaultColumns: [
      'orderNumber',
      'email',
      'status',
      'paymentStatus',
      'totalPaise',
      'createdAt',
    ],
    listSearchableFields: ['orderNumber', 'email', 'phone'],
    description:
      'Order totals and payment state are snapshots. Use commerce actions to cancel or fulfil so stock remains correct.',
  },
  access: {
    admin: ({ req }) => req.user?.collection === 'users',
    create: never,
    read: isStaff,
    update: manageOrders,
    delete: never,
  },
  fields: [
    {
      name: 'orderNumber',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      access: { update: never },
    },
    {
      name: 'accessTokenHash',
      type: 'text',
      required: true,
      unique: true,
      admin: { hidden: true },
      access: { read: never, update: never },
    },
    {
      name: 'cart',
      type: 'relationship',
      relationTo: 'carts',
      required: true,
      index: true,
      access: { update: never },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending_payment',
      index: true,
      options: orderStatuses.map((value) => ({
        value,
        label: value.replace(/_/g, ' '),
      })),
      access: { update: never },
    },
    {
      name: 'paymentStatus',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: ['pending', 'paid', 'failed', 'partially_refunded', 'refunded'],
      access: { update: never },
    },
    {
      name: 'paymentProvider',
      type: 'select',
      required: true,
      defaultValue: 'mock',
      options: [{ value: 'mock', label: 'Mock (development only)' }],
      access: { update: never },
    },
    {
      name: 'providerOrderId',
      type: 'text',
      unique: true,
      index: true,
      access: { update: never },
    },
    {
      name: 'paymentId',
      type: 'text',
      unique: true,
      index: true,
      access: { update: never },
    },
    {
      name: 'idempotencyKey',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { hidden: true },
      access: { read: never, update: never },
    },
    { name: 'email', type: 'email', required: true, index: true },
    { name: 'recipient', type: 'text', required: true },
    { name: 'phone', type: 'text', required: true },
    { name: 'addressLine1', type: 'text', required: true },
    { name: 'addressLine2', type: 'text' },
    { name: 'city', type: 'text', required: true },
    { name: 'state', type: 'text', required: true },
    { name: 'pincode', type: 'text', required: true, index: true },
    {
      name: 'items',
      type: 'array',
      required: true,
      fields: [
        {
          name: 'variant',
          type: 'relationship',
          relationTo: 'variants',
          required: true,
        },
        { name: 'productTitle', type: 'text', required: true },
        { name: 'sku', type: 'text', required: true },
        integerField('quantity', { required: true, min: 1 }),
        paiseField('unitPricePaise', { required: true }),
        paiseField('lineDiscountPaise', { required: true, defaultValue: 0 }),
      ],
    },
    {
      name: 'stockReservations',
      type: 'array',
      admin: { hidden: true },
      access: { read: never, update: never },
      fields: [
        {
          name: 'variant',
          type: 'relationship',
          relationTo: 'variants',
          required: true,
        },
        integerField('quantity', { required: true, min: 1 }),
      ],
    },
    paiseField('subtotalPaise', { required: true }),
    paiseField('discountPaise', { required: true, defaultValue: 0 }),
    paiseField('shippingPaise', { required: true, defaultValue: 0 }),
    paiseField('giftNotePaise', { required: true, defaultValue: 0 }),
    paiseField('giftNoteRegularPaise', {
      required: true,
      defaultValue: 0,
      admin: {
        description:
          'Regular gift-note price when the order was placed; shown struck through if the note was free.',
      },
    }),
    paiseField('totalPaise', { required: true }),
    { name: 'couponCode', type: 'text' },
    {
      name: 'coupon',
      type: 'relationship',
      relationTo: 'coupons',
      index: true,
    },
    {
      name: 'couponCounted',
      type: 'checkbox',
      defaultValue: false,
      access: { update: never },
    },
    { name: 'giftEnabled', type: 'checkbox', defaultValue: false },
    { name: 'giftRecipient', type: 'text', maxLength: 100 },
    { name: 'giftMessage', type: 'textarea', maxLength: 200 },
    { name: 'reservationExpiresAt', type: 'date', required: true, index: true },
    {
      name: 'tracking',
      type: 'group',
      fields: [
        { name: 'carrier', type: 'text' },
        { name: 'trackingNumber', type: 'text', index: true },
        { name: 'trackingUrl', type: 'text' },
        { name: 'shippedAt', type: 'date' },
      ],
    },
    { name: 'paidAt', type: 'date', access: { update: never } },
    {
      name: 'confirmationEmailSentAt',
      type: 'date',
      admin: { hidden: true },
      access: { update: never },
    },
    { name: 'cancelledAt', type: 'date', access: { update: never } },
  ],
  hooks: { afterChange: [auditChange] },
  endpoints: [fulfillmentEndpoint],
}
