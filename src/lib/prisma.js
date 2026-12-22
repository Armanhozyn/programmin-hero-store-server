import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import contractJson from '../../prisma/contract.json' with { type: 'json' };

const contract = contractFromJson(contractJson);

export const db =
  globalThis.__db ||
  postgres({
    contract,
    url: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__db = db;
}

export default db;