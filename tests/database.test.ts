import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { connection, databaseUrl, migrationUrl } from "@/lib/databaseUrl";

const pooled = "postgres://postgres.ref:p%40ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";

describe("database", () => {
  it("closes every table to a host's public web API", async () => {
    const open = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename::text FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`;
    expect(open).toEqual([]);
  });
  it("accepts the setting names of each host", () => {
    expect(databaseUrl({ POSTGRES_URL: "b" })).toBe("b");
    expect(databaseUrl({ DATABASE_URL: "a", POSTGRES_URL: "b" })).toBe("a");
    expect(migrationUrl({ DATABASE_URL: "postgresql://x@h/d", POSTGRES_URL_NON_POOLING: pooled })).toBe("postgresql://x@h/d");
    expect(migrationUrl({ POSTGRES_URL: pooled, POSTGRES_URL_NON_POOLING: pooled.replace("6543", "5432") })).toMatch(/:5432\/postgres\?.*sslaccept=strict/);
  });
  it("always checks Supabase's certificate and keeps the password intact", () => {
    const c = connection(pooled);
    expect(c.ssl?.ca).toContain("BEGIN CERTIFICATE");
    expect(c.connectionString).toBe("postgres://postgres.ref:p%40ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres");
    expect(connection("postgresql://a@localhost/b")).toEqual({ connectionString: "postgresql://a@localhost/b" });
  });
});
