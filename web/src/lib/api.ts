export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let activeGetRequests = 0;
function trackFetchDelta(delta: number) {
  if (typeof window === 'undefined') return;
  activeGetRequests = Math.max(0, activeGetRequests + delta);
  window.dispatchEvent(
    new CustomEvent('baize:fetch-progress', { detail: { active: activeGetRequests } }),
  );
}

export async function apiFetch<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = options.body !== undefined ? 'POST' : 'GET', body, signal } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  trackFetchDelta(1);
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      signal,
    });
  } catch (err) {
    trackFetchDelta(-1);
    throw err;
  }
  trackFetchDelta(-1);

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const code = typeof json?.error === 'string' ? json.error : `HTTP_${res.status}`;
    const message =
      typeof json?.message === 'string'
        ? json.message
        : `请求失败 (${res.status})`;
    if (res.status === 401 && !path.startsWith('/api/auth/') && !path.startsWith('/api/public/')) {
      window.dispatchEvent(new CustomEvent('baize:unauthorized'));
    }
    throw new ApiError(res.status, code, message);
  }

  return (json ?? text) as T;
}

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}
