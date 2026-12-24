import { z } from 'zod';

export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99),
      })
    )
    .min(1, 'Your cart is empty')
    .max(20, 'Too many different items in one order'),
});

export const statusSchema = z.object({
  status: z.enum(['APPROVED', 'COMPLETED', 'CANCELLED'], {
    message: 'Status must be APPROVED, COMPLETED or CANCELLED',
  }),
});