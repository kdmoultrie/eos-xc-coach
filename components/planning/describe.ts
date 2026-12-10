// Plain-language summaries of a workout's main set, used where a practice shows the workout it uses.
import type { Recovery, Rep, WorkoutBody } from '../../lib/planning/workout';
import { formatClock, pacePerMile } from './units';

const rep = (r: Rep) => (r.meters ? `${r.meters} m` : formatClock(r.seconds));
const rec = (r: Recovery) =>
  r.kind === 'none'
    ? 'no recovery'
    : r.kind === 'time'
      ? `${formatClock(r.seconds)} recovery`
      : `${r.meters} m recovery`;

export function describeBody(b: WorkoutBody): string {
  switch (b.type) {
    case 'continuous': {
      const d = b.run.meters ? `${(b.run.meters / 1609.344).toFixed(1)} mi` : formatClock(b.run.seconds);
      return b.run.pace ? `${d} at ${formatClock(pacePerMile(b.run.pace))}/mi` : `${d} continuous`;
    }
    case 'interval':
      return `${b.reps} × ${rep(b.rep)} · ${rec(b.recovery)}`;
    case 'multiSet':
      return `${b.sets} × (${b.reps} × ${rep(b.rep)}) · ${rec(b.recovery)}; ${rec(b.setRecovery)} between sets`;
    case 'broken':
      return `${b.parts.map(rep).join(' + ')} · ${rec(b.recovery)}`;
    case 'progression':
      return `${b.stages.length}-stage progression · ${b.stages
        .map((s) => (s.meters ? `${(s.meters / 1609.344).toFixed(1)} mi` : formatClock(s.seconds)))
        .join(' / ')}`;
    case 'mixed':
      return `${b.blocks.length} blocks · ${b.blocks.map((x) => describeBody(x.body)).join(' then ')}`;
  }
}
