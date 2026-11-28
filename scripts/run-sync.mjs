// Trigger the schedule sync on a running app (default: local dev server).
// Usage: npm run db:sync [-- https://your-deployment.vercel.app]
const base = process.argv[2] ?? "http://localhost:3000";
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET is not set (add it to .env.local)");

console.log(`Syncing via ${base} … (usually ~20s, max 60s)`);
const res = await fetch(`${base}/api/cron/sync-schedule`, {
  headers: { Authorization: `Bearer ${secret}` },
});
console.log(res.status, JSON.stringify(await res.json(), null, 2));
if (!res.ok) process.exit(1);
