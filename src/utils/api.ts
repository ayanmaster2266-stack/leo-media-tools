export interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  proxyBlocked?: boolean;
}

export function encodeTargetPayload(rawUrl: string): string {
  const bytes = new TextEncoder().encode(rawUrl);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<ApiResponse<T>> {
  let res: Response;
  try {
    res = await fetch(input, {
      credentials: 'include',
      ...init,
    });
  } catch (err) {
    const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Could not reach the media processing server${detail}. Please refresh the page or try again.`,
    };
  }

  const rawText = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const proxyBlocked = !parsed && res.status === 403;
    const strippedSnippet = !parsed && rawText
      ? rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
      : '';
    const serverMsg =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      (strippedSnippet
        ? `Request blocked or rejected (HTTP ${res.status}): ${strippedSnippet}`
        : `Request failed with server status ${res.status}.`);
    return {
      ok: false,
      status: res.status,
      data: parsed as T | null,
      error: serverMsg,
      proxyBlocked,
    };
  }

  return {
    ok: true,
    status: res.status,
    data: parsed as T,
  };
}
