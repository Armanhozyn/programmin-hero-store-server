export const ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
});

export const ORDER_STATUS = Object.freeze({
  PENDING: 'PENDING',
  PAID: 'PAID',
  APPROVED: 'APPROVED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  PAID: 'PAID',
  FAILED: 'FAILED',
});

export const CATEGORIES = Object.freeze(['Electronics', 'Books', 'Fashion', 'Home', 'Other']);

export const ORDER_STATUSES = Object.values(ORDER_STATUS);
export const REVENUE_STATUSES = Object.freeze(['PAID', 'APPROVED', 'COMPLETED']);