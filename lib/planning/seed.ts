// Fictional sample prescriptions for the review build. Built through the real lifecycle so every
// version and history entry follows the same rules as coach-created ones.
import {
  authorize,
  createDraft,
  publish,
  schedule,
  submitForReview,
  validate,
  type Actor,
  type PrescriptionVersion,
} from './lifecycle';
import type { Workout } from './workout';

export const SAMPLE_COACHES: readonly Actor[] = [
  { id: 'coach-head', name: 'Head Coach', role: 'head' },
  { id: 'coach-asst', name: 'Assistant Coach', role: 'assistant' },
];
const [head, asst] = SAMPLE_COACHES;
const AT = '2027-07-12T18:00:00Z';

const threshold: Workout = {
  title: 'Threshold 5 × 1000',
  header: { warmUp: '½ mile easy + mobility', coolDown: '2 miles easy', strides: { count: 4, meters: 100 } },
  body: {
    type: 'interval',
    reps: 5,
    rep: { meters: 1000, seconds: 255 },
    recovery: { kind: 'time', seconds: 90 },
  },
};

const progression: Workout = {
  title: 'Aerobic progression',
  header: { warmUp: '1 mile easy', coolDown: '1 mile easy' },
  body: {
    type: 'progression',
    stages: [
      { meters: 3218, pace: 342 },
      { meters: 3218, pace: 326 },
      { meters: 1609, pace: 311 },
    ],
  },
};

const longRun: Workout = {
  title: 'Long run',
  header: {},
  body: { type: 'continuous', run: { meters: 12875, pace: 360 } },
};

const speed: Workout = {
  title: 'Speed development 2 × (4 × 200)',
  header: { warmUp: '1 mile easy + drills', coolDown: '1 mile easy' },
  body: {
    type: 'multiSet',
    sets: 2,
    reps: 4,
    rep: { meters: 200, seconds: 38 },
    recovery: { kind: 'distance', meters: 200, seconds: 60 },
    setRecovery: { kind: 'time', seconds: 240 },
  },
};

export function sampleVersions(): PrescriptionVersion[] {
  const p1 = publish(
    schedule(
      authorize(
        submitForReview(validate(createDraft('rx-threshold', threshold, asst, AT), asst, AT), asst, AT),
        head,
        AT,
      ),
      '2027-07-13',
      head,
      AT,
    ),
    head,
    AT,
  );
  const p2 = authorize(
    submitForReview(validate(createDraft('rx-progression', progression, asst, AT), asst, AT), asst, AT),
    head,
    AT,
  );
  const p3 = createDraft('rx-long-run', longRun, head, AT);
  const p4 = submitForReview(validate(createDraft('rx-speed', speed, asst, AT), asst, AT), asst, AT);
  return [p1, p2, p3, p4];
}
