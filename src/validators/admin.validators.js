import { z } from 'zod';
import { ROLES } from '../constants.js';

export const updateUserSchema = z
  .object({
    role: z.enum(Object.values(ROLES), { message: 'Invalid role' }).optional(),
    isBlocked: z.boolean({ message: 'isBlocked must be true or false' }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Send role or isBlocked',
  });