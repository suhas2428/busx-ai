import { readFileSync } from "node:fs";
import path from "node:path";

type Vars = Record<string, string | undefined>;
/** Hosts name this setting differently: DATABASE_URL here and on Neon, POSTGRES_URL from Supabase on Vercel. */
export const databaseUrl = (v: Vars) => v.DATABASE_URL || v.POSTGRES_URL;
/** Migrations hold a session lock, so they need the address without transaction pooling when there is one. */
export const migrationUrl = (v: Vars) => {
  const url = v.DATABASE_URL ? v.DATABASE_URL_UNPOOLED || v.DATABASE_URL : v.POSTGRES_URL_NON_POOLING || v.POSTGRES_URL;
  if (!url || !isSupabase(url)) return url;
  const u = new URL(url);
  u.search = "";
  u.searchParams.set("sslmode", "require");
  u.searchParams.set("sslaccept", "strict");
  u.searchParams.set("sslcert", caPath());
  return u.toString();
};

const caPath = () => path.join(process.cwd(), "certs/supabase-ca.pem");
const isSupabase = (url: string) => /\.supabase\.(com|co)$/.test(new URL(url).hostname);

/** Supabase signs its database certificates itself, so its authority is given here and still checked. */
export function connection(url: string): { connectionString: string; ssl?: { ca: string } } {
  if (!isSupabase(url)) return { connectionString: url };
  const u = new URL(url);
  u.search = ""; // An sslmode in the address would override the check below.
  return { connectionString: u.toString(), ssl: { ca: readFileSync(caPath(), "utf8") } };
}
