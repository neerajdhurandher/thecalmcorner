import { MockPaymentProvider } from './mock'

const globalForPayments = globalThis as typeof globalThis & {
  __theCalmCornerMockPayments?: MockPaymentProvider
}

export function getMockPaymentProvider() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Online checkout is disabled until a production payment gateway is configured.',
    )
  }
  globalForPayments.__theCalmCornerMockPayments ??= new MockPaymentProvider()
  return globalForPayments.__theCalmCornerMockPayments
}
