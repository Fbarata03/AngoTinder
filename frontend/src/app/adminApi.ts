// Admin-panel HTTP client. Uses the admin token stored by the panel login or by
// "Painel de administração" in Settings (POST /admin/session).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ENV_API = (import.meta as any).env?.VITE_API_URL as string | undefined;
const DEFAULT_PROD_API = "https://api.angotinder.me/api";
const BASE_URL = (() => {
  if (ENV_API) return ENV_API;
  if (typeof window === "undefined") return "/api";
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" ? "/api" : DEFAULT_PROD_API;
})();
const HTTP_BASE = BASE_URL.startsWith("http") ? BASE_URL.replace(/\/api\/?$/, "") : "";

export function resolvePhoto(url: string): string {
  if (!url) return url;
  if (url.startsWith("http")) return url;
  if (HTTP_BASE && url.startsWith("/static/")) return `${HTTP_BASE}${url}`;
  return url;
}

export function adminRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("admin_token");
  return fetch(`${BASE_URL}/admin${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers as Record<string, string> | undefined),
    },
    ...options,
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.text();
      // Only throw auth-specific error object so callers can detect 401/403
      if (res.status === 401 || res.status === 403) {
        const e = new Error(err || `HTTP ${res.status}`);
        (e as any).status = res.status;
        throw e;
      }
      throw new Error(err || `HTTP ${res.status}`);
    }
    return res.json() as Promise<T>;
  });
}
