'use client';
/**
 * Frontend-only helpers: a fetch wrapper that surfaces backend errors,
 * a data-loading hook, formatters and a tiny cross-component event bus.
 * Nothing here changes how the backend is called — same URLs, methods and payloads.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** fetch + JSON parse; throws with the backend's `error` message when the response is not ok. */
export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (!res.ok) {
    const msg = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

/** JSON request init for POST / PATCH bodies. */
export function jsonBody(method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Loads data whenever `deps` change or `reload()` is called. Keeps the previous data
 * visible while a refresh is in flight. `loading` is true until the current request settles.
 */
export function useLoader<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [nonce, setNonce] = useState(0);
  const key = JSON.stringify([deps, nonce]);
  const [state, setState] = useState<{ data: T | null; error: string | null; key: string | null }>({ data: null, error: null, key: null });
  const loaderRef = useRef(loader);
  useEffect(() => { loaderRef.current = loader; });

  useEffect(() => {
    let cancelled = false;
    loaderRef.current().then(
      data => { if (!cancelled) setState({ data, error: null, key }); },
      err => { if (!cancelled) setState(s => ({ data: s.data, error: errorMessage(err), key })); },
    );
    return () => { cancelled = true; };
  }, [key]);

  const reload = useCallback(() => setNonce(n => n + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== key, initialLoading: state.key === null, reload };
}

/* ---------- formatting ---------- */

export function fmtINR(n: number | null | undefined, lakhDigits = 1) {
  const v = Number(n ?? 0);
  if (v >= 100000) return `₹${(v / 100000).toFixed(lakhDigits)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(0)}k`;
  return `₹${v}`;
}

export function pct(n: number | null | undefined) {
  return `${(Number(n ?? 0) * 100).toFixed(1)}%`;
}

export function humanize(s: string) {
  const t = s.replaceAll('_', ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ---------- events: toasts + "data changed" ---------- */

export type ToastTone = 'success' | 'error' | 'info';
export interface ToastDetail { id: number; message: string; tone: ToastTone }

export function toast(message: string, tone: ToastTone = 'success') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ToastDetail>('gc:toast', { detail: { id: Date.now() + Math.random(), message, tone } }));
}

/** Fired after a mutation made outside the current page (e.g. an AI action was confirmed). */
export function emitDataChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('gc:data-changed'));
}

export function useDataChanged(cb: () => void) {
  const ref = useRef(cb);
  useEffect(() => { ref.current = cb; });
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener('gc:data-changed', h);
    return () => window.removeEventListener('gc:data-changed', h);
  }, []);
}
