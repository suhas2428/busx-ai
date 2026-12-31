import { execSync } from "node:child_process";

const run = (command) => execSync(command, { stdio: "inherit" });

// Previews must not change the live database.
if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
    console.error("No database address is set. Connect a PostgreSQL database to this Vercel project, then redeploy.");
    process.exit(1);
  }
  run("npm run db:deploy");
  run("npm run db:seed");
}
run("npm run build");
