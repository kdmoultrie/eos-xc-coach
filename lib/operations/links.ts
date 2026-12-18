// 011-TA15.B Deep links with a return route (TA15-D018). Links out of Operations Home and Operational
// Intelligence carry `from`, the view they left (filters included, since filters live in the address), so the
// destination can offer a way back. Only in-app Operations and Competition paths are accepted as `from`.

/** Adds the return route to an in-app link. */
export function withReturn(href: string, from: string) {
  const [path, hash = ''] = href.split('#');
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}from=${encodeURIComponent(from)}${hash ? `#${hash}` : ''}`;
}

const LABELS: Readonly<Record<string, string>> = {
  '/operations/': 'Operations Home',
  '/operations/intelligence/': 'Operational Intelligence',
  '/operations/actions/': 'Action Center',
  '/operations/calendar/': 'Operational Calendar',
  '/operations/inbox/': 'Operational Inbox',
  '/operations/workflows/': 'Workflow Center',
  '/operations/search/': 'Search',
};

/** The safe return target and its label, or null for anything that is not an in-app path. */
export function returnTarget(from: string | null): { href: string; label: string } | null {
  if (!from || !/^\/(operations|competition)\/[\w\-/]*(\?[\w\-=&%.]*)?$/.test(from) || from.includes('//'))
    return null;
  const path = from.split('?')[0];
  const label = LABELS[path] ?? 'previous view';
  return { href: from, label };
}
