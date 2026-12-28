import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validateInitData } from "@/server/telegram";

const TOKEN = "123456:test-token";
const NOW = 1_800_000_000_000;

function sign(fields: Record<string, string>, token = TOKEN) {
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const fields = { auth_date: String(NOW / 1000 - 10), user: JSON.stringify({ id: 42, first_name: "Ali" }) };

describe("validateInitData", () => {
  it("accepts valid initData", () => {
    expect(validateInitData(sign(fields), TOKEN, 3600, NOW).id).toBe(42);
  });
  it("rejects a tampered user", () => {
    const p = new URLSearchParams(sign(fields));
    p.set("user", JSON.stringify({ id: 43, first_name: "Ali" }));
    expect(() => validateInitData(p.toString(), TOKEN, 3600, NOW)).toThrow();
  });
  it("rejects another bot's signature", () => {
    expect(() => validateInitData(sign(fields, "999:other"), TOKEN, 3600, NOW)).toThrow();
  });
  it("rejects expired initData", () => {
    expect(() => validateInitData(sign(fields), TOKEN, 3600, NOW + 7_200_000)).toThrow();
  });
  it("rejects missing hash", () => {
    expect(() => validateInitData("auth_date=1", TOKEN, 3600, NOW)).toThrow();
  });
});
