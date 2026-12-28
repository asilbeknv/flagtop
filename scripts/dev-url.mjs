// Prints a local URL that opens FlagTop in a browser as a test Telegram user.
// Usage: npm run dev:url -- [telegramId] [firstName] [language]
import { createHmac } from "node:crypto";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set in .env.local");
  process.exit(1);
}
const [id = "1001", name = "Test", lang = "uz"] = process.argv.slice(2);
const params = new URLSearchParams({
  auth_date: String(Math.floor(Date.now() / 1000)),
  query_id: `dev-${Date.now()}`,
  user: JSON.stringify({ id: Number(id), first_name: name, username: `user${id}`, language_code: lang }),
});
const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
const secret = createHmac("sha256", "WebAppData").update(token).digest();
params.set("hash", createHmac("sha256", secret).update(check).digest("hex"));

const launch = new URLSearchParams({
  tgWebAppData: params.toString(),
  tgWebAppVersion: "8.0",
  tgWebAppPlatform: "tdesktop",
  tgWebAppThemeParams: "{}",
});
const base = process.env.DEV_URL ?? "http://localhost:3000";
console.log(`${base}/#${launch}`);
