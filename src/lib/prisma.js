import 'dotenv/config';
import mariadb from '@prisma/orm-mariadb/runtime';
import { contractFromJson } from '@prisma/orm-mariadb/static';
import contractJson from '../../prisma/contract.json' with { type: 'json' };

const contract = contractFromJson(contractJson);

export const db =
  globalThis.__db ||
  mariadb({
    contract,
    url: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__db = db;
}

export default db;