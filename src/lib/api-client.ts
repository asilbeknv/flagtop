import type { TKey } from "@/i18n";

export class ClientApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

let initData = "";
export const setInitData = (value: string) => {
  initData = value;
};

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { Authorization: `tma ${initData}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientApiError(res.status, json.error ?? "internal_error");
  return json as T;
}

export function errorKey(e: unknown): TKey {
  if (e instanceof ClientApiError) {
    if (e.status === 401) return "sessionExpired";
    if (e.status === 429) return "rateLimited";
    if (e.code === "daily_completed") return "dailyCompleted";
  }
  return "error";
}
