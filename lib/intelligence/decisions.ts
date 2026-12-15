// 011-I Coaching Decision Center and Decision Outcomes (UX-007.10–.12, UX-008-D §9–11). A decision
// is a planning record with the shared lifecycle: the head coach authorizes it. Authorizing a decision
// never changes a prescription by itself; a prescription change still goes through the planning
// adjustment workflow. Outcomes are recorded afterwards with an explicit attribution certainty.
import type { Issue } from '../planning/workout';
import type { Evidence } from './findings';

const issue = (level: Issue['level'], code: string, message: string, path = ''): Issue => ({
  level,
  code,
  message,
  path,
});

export type Disposition = 'maintain' | 'monitor' | 'investigate' | 'adjust' | 'refer';
export const DISPOSITIONS: readonly { id: Disposition; label: string; detail: string }[] = [
  { id: 'maintain', label: 'Maintain prescription', detail: 'Continue the existing authorized program.' },
  { id: 'monitor', label: 'Monitor response', detail: 'Collect additional evidence before reconsidering.' },
  {
    id: 'investigate',
    label: 'Investigate further',
    detail: 'Resolve missing context or conflicting observations.',
  },
  {
    id: 'adjust',
    label: 'Prepare prescription adjustment',
    detail: 'Review volume, intensity, recovery or supplemental work.',
  },
  {
    id: 'refer',
    label: 'Refer to appropriate staff',
    detail: 'Request evaluation by authorized support personnel.',
  },
];

export interface ImpactInput {
  readonly reps: number;
  readonly meters: number;
  readonly repSeconds: number;
  readonly recoverySeconds: number;
}

export interface Decision {
  readonly athleteIds: readonly string[];
  /** The finding (or race result) that prompted the decision, with the evidence as it stood. */
  readonly source: {
    readonly kind: 'finding' | 'race' | 'coach';
    readonly id: string;
    readonly title: string;
  };
  readonly evidence: readonly Evidence[];
  readonly disposition: Disposition | null;
  readonly rationale: string;
  readonly reviewCheckpoint: string;
  /** For "Prepare prescription adjustment": the proposed dosage, previewed before authorization. */
  readonly proposal: { readonly original: ImpactInput; readonly proposed: ImpactInput } | null;
}

export const decisionId = (stamp: string) => `dc-${stamp}`;

export function validateDecision(d: Decision): Issue[] {
  const out: Issue[] = [];
  if (!d.athleteIds.length)
    out.push(issue('error', 'decision.athletes', 'Choose the athletes this decision affects.'));
  if (!d.disposition)
    out.push(issue('error', 'decision.disposition', 'Select a coaching disposition.', 'disposition'));
  if (!d.rationale.trim())
    out.push(issue('error', 'decision.rationale', 'Record the coaching rationale.', 'rationale'));
  if (!d.reviewCheckpoint.trim())
    out.push(issue('warning', 'decision.checkpoint', 'No review checkpoint set.', 'reviewCheckpoint'));
  if (d.disposition === 'adjust' && !d.proposal)
    out.push(
      issue(
        'error',
        'decision.proposal',
        'Preview the proposed adjustment before authorization.',
        'proposal',
      ),
    );
  if (d.proposal) {
    const p = d.proposal.proposed;
    if (!(
      Number.isInteger(p.reps) &&
      p.reps >= 1 &&
      p.repSeconds > 0 &&
      p.recoverySeconds >= 0 &&
      p.meters > 0
    ))
      out.push(
        issue(
          'error',
          'decision.proposalValues',
          'The proposed dosage needs whole repetitions and positive times.',
          'proposal',
        ),
      );
  }
  return out;
}

/** Deterministic dosage for an interval main set (warm-up and cool-down excluded; no final rest). */
export function dosage(x: ImpactInput) {
  const work = x.reps * x.repSeconds;
  const rest = Math.max(0, x.reps - 1) * x.recoverySeconds;
  return {
    volume: x.reps * x.meters,
    work,
    rest,
    mainSet: work + rest,
    workToRest: rest ? Math.round((work / rest) * 100) / 100 : null,
  };
}

export function impact(original: ImpactInput, proposed: ImpactInput) {
  const a = dosage(original);
  const b = dosage(proposed);
  return {
    original: a,
    proposed: b,
    volumeChange: a.volume ? Math.round(((b.volume - a.volume) / a.volume) * 100) : null,
  };
}

// ---------- Outcomes ----------

export type Attribution = 'uncertain' | 'notAttributable' | 'supported';
export const ATTRIBUTION_LABEL: Readonly<Record<Attribution, string>> = {
  uncertain: 'Attribution uncertain',
  notAttributable: 'Not attributable to the decision',
  supported: 'Supported by comparable evidence',
};

export interface DecisionOutcome {
  readonly decisionId: string;
  readonly decisionVersion: number;
  readonly executed: string;
  readonly observed: string;
  readonly attribution: Attribution;
  readonly reviewedOn: string;
}

export const outcomeId = (decision: string) => `oc-${decision}`;

export function validateOutcome(o: DecisionOutcome): Issue[] {
  const out: Issue[] = [];
  if (!o.decisionId)
    out.push(issue('error', 'outcome.decision', 'An outcome belongs to an authorized decision.'));
  if (!o.observed.trim())
    out.push(issue('error', 'outcome.observed', 'Describe what was observed afterwards.', 'observed'));
  if (o.attribution === 'supported')
    out.push(
      issue(
        'warning',
        'outcome.attribution',
        'Check that comparable evidence supports attribution; other context may have changed.',
        'attribution',
      ),
    );
  return out;
}
