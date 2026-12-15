// 011-I Coaching Intelligence placeholder (UX-007.01–.03, .09). The XC Intelligence platform is not
// integrated yet, so findings here come from a few stated review rules applied to recorded data. Every
// finding carries its rule, the evidence it used, where that evidence came from and its limitations.
// There are no scores, no diagnoses and no causes: a finding is something for the coach to look at.
import type { Athlete } from '../domain/types';
import type { PracticeSession } from '../execution/session';
import { reconcile } from '../execution/session';

export type Classification =
  'positive' | 'monitor' | 'investigate' | 'evidenceGap' | 'decisionRequired' | 'restriction';
export const CLASS_LABEL: Readonly<Record<Classification, string>> = {
  positive: 'Positive pattern',
  monitor: 'Monitor',
  investigate: 'Investigate',
  evidenceGap: 'Evidence gap',
  decisionRequired: 'Decision required',
  restriction: 'Restriction',
};
export const CLASS_ORDER: readonly Classification[] = [
  'decisionRequired',
  'investigate',
  'evidenceGap',
  'monitor',
  'positive',
  'restriction',
];

export interface Evidence {
  readonly label: string;
  readonly value: string;
  readonly source: string;
}

export interface Finding {
  readonly id: string;
  readonly athleteId: string;
  readonly classification: Classification;
  readonly title: string;
  readonly rule: string;
  readonly evidence: readonly Evidence[];
  readonly limitations: readonly string[];
  /** The date the rule was applied (the review snapshot date). */
  readonly asOf: string;
}

/**
 * Placeholder review rules. They are deliberately few and simple, and are replaced by the XC
 * Intelligence platform's methods when it is integrated (CTP-008 release 011, later).
 */
export const REVIEW_RULES = {
  completion: { threshold: 0.8, text: 'Sessions completed below 80% of sessions prescribed' },
  pace: { threshold: 0.7, text: 'Pace adherence below 70% of paced sessions' },
  improvement: { seconds: 45, text: 'Latest recorded 5K is the best, 45 s or more faster than the first' },
} as const;

const FIXTURE = 'Training log (fictional review fixture)';
const RACES = 'Recorded races (fictional review fixture)';
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}% (${a} of ${b})`;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function athleteFindings(a: Athlete, asOf: string): Finding[] {
  const out: Finding[] = [];
  const [done, total] = a.sessions;
  if (!total)
    out.push({
      id: `f-${a.id}-nosessions`,
      athleteId: a.id,
      classification: 'evidenceGap',
      title: 'No prescribed sessions on record',
      rule: 'Completion needs at least one prescribed session',
      evidence: [{ label: 'Sessions prescribed', value: '0', source: FIXTURE }],
      limitations: ['Nothing can be said about training response without records.'],
      asOf,
    });
  else if (done / total < REVIEW_RULES.completion.threshold)
    out.push({
      id: `f-${a.id}-completion`,
      athleteId: a.id,
      classification: 'investigate',
      title: 'Training completion below prescribed volume',
      rule: REVIEW_RULES.completion.text,
      evidence: [
        { label: 'Sessions completed', value: pct(done, total), source: FIXTURE },
        { label: 'Attendance', value: pct(a.attendance[0], a.attendance[1]), source: FIXTURE },
      ],
      limitations: [
        'Cause not established.',
        'Coach-approved modifications are not separated in the fixture; Live Practice records do separate them.',
      ],
      asOf,
    });
  const [onPace, paced] = a.pace;
  if (paced && onPace / paced < REVIEW_RULES.pace.threshold)
    out.push({
      id: `f-${a.id}-pace`,
      athleteId: a.id,
      classification: 'monitor',
      title: 'Pace adherence below the review rule',
      rule: REVIEW_RULES.pace.text,
      evidence: [{ label: 'Sessions on prescribed pace', value: pct(onPace, paced), source: FIXTURE }],
      limitations: ['Terrain, weather and pace-group changes are not recorded in the fixture.'],
      asOf,
    });
  const r = a.races;
  if (
    r.length >= 2 &&
    r[r.length - 1] === Math.min(...r) &&
    r[0] - r[r.length - 1] >= REVIEW_RULES.improvement.seconds
  )
    out.push({
      id: `f-${a.id}-improvement`,
      athleteId: a.id,
      classification: 'positive',
      title: 'Recorded 5K improving across the season',
      rule: REVIEW_RULES.improvement.text,
      evidence: [
        { label: 'First recorded 5K', value: mmss(r[0]), source: RACES },
        { label: 'Latest recorded 5K', value: mmss(r[r.length - 1]), source: RACES },
        { label: 'Races recorded', value: String(r.length), source: RACES },
      ],
      limitations: [
        'Courses and conditions differ between races.',
        'Improvement is not a measure of capacity.',
      ],
      asOf,
    });
  return out;
}

/** Missing records carried forward from Live Practice sessions (UX-006.13 → UX-007 evidence gaps). */
export function practiceGapFindings(sessions: readonly PracticeSession[], asOf: string): Finding[] {
  const out: Finding[] = [];
  for (const s of sessions) {
    const rc = reconcile(s);
    for (const id of rc.domains.running.missing)
      out.push({
        id: `f-${id}-missing-${s.id}`,
        athleteId: id,
        classification: 'evidenceGap',
        title: 'Incomplete training execution records',
        rule: 'An attending athlete has no running record in a Live Practice session',
        evidence: [
          { label: 'Practice', value: `${s.practice.title} · ${s.date}`, source: 'Live Practice session' },
          {
            label: 'Session status',
            value: s.status === 'closed' ? 'Completed with missing records' : 'In progress',
            source: 'Live Practice session',
          },
        ],
        limitations: ['Missing records are not counted as completed or as missed training.'],
        asOf,
      });
  }
  return out;
}

export function sortFindings(list: readonly Finding[]): Finding[] {
  return [...list].sort(
    (a, b) => CLASS_ORDER.indexOf(a.classification) - CLASS_ORDER.indexOf(b.classification),
  );
}

export function classCounts(list: readonly Finding[]) {
  const out = Object.fromEntries(CLASS_ORDER.map((c) => [c, 0])) as Record<Classification, number>;
  for (const f of list) out[f.classification] += 1;
  return out;
}
