// 011-TA15.B Out-of-date notice (TA15-D106). Operations records live in this browser; when another tab or
// window saves one, open pages learn of it here and say their view may be out of date. Own-tab saves are
// ignored. Nothing is synchronized anywhere else.

const CHANNEL = 'eos-ops-records';
const TAB_ID = Math.random().toString(36).slice(2);

export function announceChange(what: string) {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.postMessage({ tab: TAB_ID, what });
    c.close();
  } catch {
    // BroadcastChannel unavailable: other tabs simply are not told.
  }
}

/** Calls back when another tab changes an Operations record. Returns an unsubscribe function. */
export function onExternalChange(cb: (what: string) => void): () => void {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (e: MessageEvent<{ tab?: string; what?: string }>) => {
      if (e.data?.tab && e.data.tab !== TAB_ID) cb(e.data.what ?? 'records');
    };
    return () => c.close();
  } catch {
    return () => undefined;
  }
}
