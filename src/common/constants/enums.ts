export const CURRENCIES = ['EGP', 'SAR', 'AED', 'QAR', 'EUR', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'check',
  'online',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INVOICE_PAYMENT_STATUSES = ['paid', 'unpaid', 'partial'] as const;
export type InvoicePaymentStatus = (typeof INVOICE_PAYMENT_STATUSES)[number];
