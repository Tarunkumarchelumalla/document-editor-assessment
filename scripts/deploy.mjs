// Deploys to Vercel. Run `npx vercel login` once first.
// Sends the app's settings from .env.local, but never the service role key.
import { spawnSync } from "node:child_process";

const SETTINGS = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
];

function vercel(args, input) {
  const result = spawnSync(`npx --yes vercel ${args}`, {
    shell: true,
    input,
    stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
  });
  if (result.status !== 0) {
    console.error(`\nStopped: "vercel ${args}" failed.`);
    process.exit(1);
  }
}

vercel("link --yes --project folio-docs");
for (const name of SETTINGS) {
  const value = process.env[name];
  if (value) vercel(`env add ${name} production --force`, value);
  else console.log(`Skipped ${name}: empty in .env.local`);
}
vercel("deploy --prod --yes");
