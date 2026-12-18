'use client';
// 011-TA15.D Shared Operations context (TA15-D021–D024): the team and season are explicit choices, kept on
// this device and shown on every Operations page, so moving between pages never silently changes them.
// Only the 2027 season exists in this review build; earlier seasons would open read-only (D030).
import { useSyncExternalStore } from 'react';
import { TEAM_LABEL, type TeamContext } from '../../lib/operations/home';

const TEAM_KEY = 'eos-ops-team';
const SEASON_KEY = 'eos-ops-season';
const EVENT = 'eos-ops-context';
export const SEASONS: readonly { id: string; label: string; state: 'current' | 'archived' }[] = [
  { id: '2027', label: '2027 season', state: 'current' },
];

function read(key: string, ok: (v: string) => boolean, fallback: string) {
  try {
    const v = window.localStorage.getItem(key);
    return v && ok(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}
function write(key: string, v: string) {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    // Storage unavailable: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(EVENT));
}
const readTeam = () => read(TEAM_KEY, (v) => v in TEAM_LABEL, 'all') as TeamContext;
const readSeason = () => read(SEASON_KEY, (v) => SEASONS.some((s) => s.id === v), SEASONS[0].id);

/** The shared team context: Home, Intelligence and the readiness measures follow it. */
export function useOpsTeam(): [TeamContext, (t: TeamContext) => void] {
  const team = useSyncExternalStore(subscribe, readTeam, () => 'all' as TeamContext);
  return [team, (t: TeamContext) => write(TEAM_KEY, t)];
}
export function useOpsSeason(): [string, (s: string) => void] {
  const season = useSyncExternalStore(subscribe, readSeason, () => SEASONS[0].id);
  return [season, (s: string) => write(SEASON_KEY, s)];
}
export function contextLabel(team: TeamContext, season: string) {
  return `${TEAM_LABEL[team]} · ${SEASONS.find((s) => s.id === season)?.label ?? season}`;
}
