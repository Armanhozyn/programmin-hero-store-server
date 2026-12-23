import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email');
const password = z.string().min(8, 'Password must be at least 8 characters').max(72);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(60),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const googleSchema = z.object({
  credential: z.string().min(10, 'Missing Google credential'),
});