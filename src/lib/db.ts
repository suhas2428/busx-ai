import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { connection } from "./databaseUrl";
import { env } from "./env";

const g = globalThis as unknown as { __busxDb?: PrismaClient };

function client() {
  return (g.__busxDb ??= new PrismaClient({ adapter: new PrismaPg(connection(env().DATABASE_URL)) }));
}

/** Connects on first query rather than on import. */
export const db = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const c = client();
    const v = Reflect.get(c, prop);
    return typeof v === "function" ? v.bind(c) : v;
  },
});
