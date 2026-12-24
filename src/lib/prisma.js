import 'dotenv/config';
import mysql from '@prisma/orm-mysql/runtime';
import { contractFromJson } from '@prisma/orm-mysql/static';
import contractJson from '../../prisma/contract.json' with { type: 'json' };

const contract = contractFromJson(contractJson);

export const db =
  globalThis.__db ||
  mysql({
    contract,
    url: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__db = db;
}

export default db;