const BASE = `${(import.meta.env.VITE_API_URL as string | undefined) ?? ''}/api/v1`;
const KEY = 'erp.tokens';

export interface Tokens { accessToken: string; refreshToken: string }

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public data?: any) {
    super(message);
  }
}

export const tokens = {
  get(): Tokens | null {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  },
  set(t: Tokens | null) {
    try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* private mode */ }
  },
};

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  const t = tokens.get();
  if (!t?.refreshToken) return false;
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: t.refreshToken }) })
    .then(async (r) => {
      if (!r.ok) return false;
      tokens.set(await r.json());
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** The current access token, refreshed first if it expires within a minute (for the WebSocket, which cannot retry a 401). */
export async function freshAccessToken(): Promise<string | null> {
  const t = tokens.get();
  if (!t?.accessToken) return null;
  try {
    const exp = JSON.parse(atob(t.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp as number;
    if (exp * 1000 - Date.now() > 60_000) return t.accessToken;
  } catch { /* not a JWT we can read: let the server decide */ return t.accessToken; }
  return (await refresh()) ? tokens.get()?.accessToken ?? null : null;
}

type Query = Record<string, string | number | boolean | undefined | null>;
const qs = (q?: Query) => {
  if (!q) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

async function parse(res: Response) {
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message || res.statusText || 'Request failed';
    throw new ApiError(res.status, msg, data?.code, data);
  }
  return data;
}

async function raw(method: string, path: string, opts: { body?: unknown; query?: Query; form?: FormData; auth?: boolean } = {}, retry = true): Promise<Response> {
  const headers: Record<string, string> = {};
  const t = tokens.get();
  if (opts.auth !== false && t) headers.Authorization = `Bearer ${t.accessToken}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
  const res = await fetch(`${BASE}${path}${qs(opts.query)}`, { method, headers, body });
  if (res.status === 401 && retry && opts.auth !== false && t) {
    if (await refresh()) return raw(method, path, opts, false);
    tokens.set(null);
    window.dispatchEvent(new Event('auth:expired'));
  }
  return res;
}

async function call<T>(method: string, path: string, opts?: Parameters<typeof raw>[2]): Promise<T> {
  return parse(await raw(method, path, opts));
}

export const api = {
  get: <T = any>(path: string, query?: Query) => call<T>('GET', path, { query }),
  post: <T = any>(path: string, body?: unknown, query?: Query) => call<T>('POST', path, { body: body ?? {}, query }),
  put: <T = any>(path: string, body?: unknown) => call<T>('PUT', path, { body: body ?? {} }),
  patch: <T = any>(path: string, body?: unknown) => call<T>('PATCH', path, { body: body ?? {} }),
  del: <T = any>(path: string, query?: Query) => call<T>('DELETE', path, { query }),
  /** public (no token) variants for login / set-password pages */
  pub: <T = any>(method: string, path: string, body?: unknown) => call<T>(method, path, { body, auth: false }),

  async upload(file: File, purpose = 'general') {
    const form = new FormData();
    form.append('file', file);
    return call<{ key: string; name: string; size: number; contentType: string }>('POST', '/files', { form, query: { purpose } });
  },

  /** download an authenticated binary (xlsx / csv) and hand it to the browser */
  async download(path: string, query?: Query, fallbackName = 'download') {
    const res = await raw('GET', path, { query });
    if (!res.ok) await parse(res);
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || fallbackName;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
};

/** URL usable in <img>/<a> - the token travels as a query parameter because those elements cannot set headers. */
/** What to put in an <img src> for a stored logo: a file key is turned into a download link with the current sign-in; an external URL is used as is. */
export function logoSrc(logo?: string | null): string | undefined {
  if (!logo) return undefined;
  if (logo.startsWith('data:') || /^https?:\/\//.test(logo)) return logo;
  const legacy = /[?&]key=([^&]+)/.exec(logo)?.[1]; // older saves kept a whole download link
  return fileUrl(legacy ? decodeURIComponent(legacy) : logo);
}

export function fileUrl(key: string) {
  const t = tokens.get();
  return `${BASE}/files${qs({ key, access_token: t?.accessToken })}`;
}
