// Input helpers for the Workout Builder. Arithmetic only.
export const METERS_PER_MILE = 1609.344;

/** "4:15" or "1:02:30" or "75" → seconds; undefined when empty or unreadable. */
export function parseClock(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return undefined;
  const parts = t.split(':').map(Number);
  if (parts.slice(1).some((p) => p > 59)) return undefined;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/** Seconds → m:ss, or h:mm:ss from an hour. */
export function formatClock(s: number | undefined | null): string {
  if (s === undefined || s === null || !Number.isFinite(s)) return '';
  const r = Math.round(s);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const sec = String(r % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export const toMiles = (m: number) => m / METERS_PER_MILE;
export const fromMiles = (mi: number) => mi * METERS_PER_MILE;

/** Seconds per km ↔ seconds per mile. */
export const pacePerMile = (perKm: number) => perKm * (METERS_PER_MILE / 1000);
export const pacePerKm = (perMile: number) => perMile / (METERS_PER_MILE / 1000);

export function formatDistance(m: number | null): string {
  if (m === null) return 'Unknown';
  return m >= 1600 ? `${toMiles(m).toFixed(2)} mi (${(m / 1000).toFixed(2)} km)` : `${Math.round(m)} m`;
}

export const optionalNumber = (text: string): number | undefined => {
  if (!text.trim()) return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
};
