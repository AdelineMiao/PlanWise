import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';

export function isIOS() { return Capacitor.getPlatform() === 'ios' && Capacitor.isNativePlatform(); }

// Auth email callbacks deliberately finish on the existing web account flow.
// Never use capacitor://localhost in account verification URLs.
export function accountRedirect(path, native = isIOS()) {
  const base = native ? process.env.REACT_APP_WEB_BASE_URL : window.location.origin;
  const url = new URL(base);
  if (native && url.protocol !== 'https:') throw new Error('iOS requires a secure web account URL.');
  return new URL(path, url.origin).toString();
}

// Sessions are memory-only in the native preview. Tokens are never persisted
// in WKWebView localStorage, preferences, files or logs. A cold start signs in again.
export function authOptions(native = isIOS()) {
  return native ? { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } } : {};
}

// Reuse existing focus-based cloud refreshes on native foreground resume.
export function subscribeIOSForeground(onActive) {
  if (!isIOS()) return () => {};
  let disposed = false;
  let handle;
  NativeApp.addListener('appStateChange', ({ isActive }) => {
    if (!disposed) onActive(isActive);
  }).then(listener => { if (disposed) listener.remove(); else handle = listener; }).catch(() => {});
  return () => { disposed = true; handle?.remove(); };
}

// WKWebView custom schemes may not expose randomUUID; use secure random bytes.
export function newEventId() {
  if (typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}
