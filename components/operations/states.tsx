'use client';
// 011-TA15.B Consistent states (TA15-D020, D106): nothing here, not delegated, some items not shown and out of
// date look and read the same everywhere, each saying why and what to do next. Filters that should survive a
// round trip live in the address (TA15-D018) through useParam.
import type { ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { EyeOff, Inbox, Lock, RefreshCw } from 'lucide-react';

export type StateKind = 'empty' | 'denied' | 'restricted' | 'stale';
const ICON = { empty: Inbox, denied: Lock, restricted: EyeOff, stale: RefreshCw };
const TITLE: Readonly<Record<StateKind, string>> = {
  empty: 'Nothing here',
  denied: 'Not delegated',
  restricted: 'Some items not shown',
  stale: 'This view may be out of date',
};

export function StateNote({
  kind,
  title,
  children,
  action,
}: {
  kind: StateKind;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = ICON[kind];
  return (
    <div className={`state-note state-${kind}`} role={kind === 'stale' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div>
        <b>{title ?? TITLE[kind]}</b>
        <div className="state-body">{children}</div>
        {action && <div className="state-actions">{action}</div>}
      </div>
    </div>
  );
}

/** A string kept in the address, so returning to the page restores it. */
export function useParam(key: string, fallback: string): [string, (v: string) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const value = params.get(key) ?? fallback;
  const set = (v: string) => {
    const q = new URLSearchParams(params.toString());
    if (v === fallback) q.delete(key);
    else q.set(key, v);
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  return [value, set];
}
