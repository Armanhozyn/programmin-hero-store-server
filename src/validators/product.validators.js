import { z } from 'zod';
import { CATEGORIES } from '../constants.js';

const title = z.string().trim().min(3, 'Title must be at least 3 characters').max(120);
const description = z.string().trim().min(10, 'Description must be at least 10 characters').max(2000);
const priceCents = z
  .number({ invalid_type_error: 'Price must be a number' })
  .int('Price must be a whole number of cents')
  .min(1, 'Price must be at least 1 cent')
  .max(10_000_000, 'Price is too high');
const category = z.enum(CATEGORIES, { message: 'Choose a valid category' });
const stock = z
  .number({ invalid_type_error: 'Stock must be a number' })
  .int('Stock must be a whole number')
  .min(0, 'Stock cannot be negative')
  .max(100000);

export const createProductSchema = z.object({
  title,
  description,
  priceCents,
  category,
  stock,
});

export const updateProductSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    priceCents: priceCents.optional(),
    category: category.optional(),
    stock: stock.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Send at least one field to update',
  });

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});