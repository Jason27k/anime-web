// Hide an anime from the schedule, or show it again, on a running app
// (default: local dev server). The id is the number in its /anime/<id> URL.
//
//   npm run anime:hide -- <id> [https://your-deployment.vercel.app]
//   npm run anime:unhide -- <id> [https://your-deployment.vercel.app]
//
// Only the app you point it at refreshes its cache right away; any other app
// on the same database catches up within a few hours.
const [action, id, base = "http://localhost:3000"] = process.argv.slice(2);
if (!["hide", "unhide"].includes(action) || !/^[1-9]\d*$/.test(id ?? "")) {
  console.error("usage: npm run anime:hide|anime:unhide -- <id> [app url]");
  process.exit(1);
}
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET is not set (add it to .env.local)");

const res = await fetch(new URL(`/api/hidden-anime/${id}`, base), {
  method: action === "hide" ? "PUT" : "DELETE",
  headers: { Authorization: `Bearer ${secret}` },
});
const text = await res.text();
if (!res.ok) {
  console.error(`Failed: HTTP ${res.status} ${text.slice(0, 300)}`);
  process.exit(1);
}
const { title } = JSON.parse(text);
console.log(
  `${action === "hide" ? "Hid" : "Unhid"} ${title} (${id}) on ${base}`,
);
