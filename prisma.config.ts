import "dotenv/config";
import { definePrismaConfig } from "prisma/config";
// import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
// import { defineConfig as ormConfig } from "@prisma/orm-mysql/config";
import { defineConfig as ormConfig } from "@prisma/orm-mariadb/config";

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./prisma/contract.prisma",
    db: {
      connection: process.env["DATABASE_URL"]!,
    },
  }),
  skills: {
    check: false,
  },
});