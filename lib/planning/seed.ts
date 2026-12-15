// Fictional sample planning records for the review build (Week 7, Jul 12–18 2027, matching the Coach
// Home snapshot). Built through the real lifecycle so every version and history entry follows the same
// rules as coach-created ones. Numbers are illustrative, not observed history.
import {
  authorize,
  createDraft,
  publish,
  schedule,
  submitForReview,
  validate,
  type Actor,
  type PlanVersion,
} from './lifecycle';
import type { TrainingGroup } from '../domain/types';
import { TRAINING_GROUPS, type GroupPrescription, type Practice } from './practice';
import { repository } from '../repository';
import { adjustmentPolicy, type Adjustment, type Pod, type PodPlan } from './programming';
import type { PlanningRepository } from './repository';
import type { Template } from './templates';
import type { Block, Competition, Emphasis, SeasonPlan } from './season';
import type { WeekPlan } from './week';
import type { Workout } from './workout';

export const SAMPLE_COACHES: readonly Actor[] = [
  { id: 'coach-head', name: 'Head Coach', role: 'head' },
  // Fictional assignment: the assistant coach is responsible for Girls G3 and Girls G4 (008.5 role rule).
  { id: 'coach-asst', name: 'Assistant Coach', role: 'assistant', groups: ['Girls G3', 'Girls G4'] },
];
const [head, asst] = SAMPLE_COACHES;
// Records were planned ahead of the season; real coach actions in this browser get later timestamps.
const AT = '2026-12-01T17:00:00Z';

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

const MI = 1609.344;
const miles = (m: number) => Math.round(m * MI);

/** Girls G1…G4 then Boys G1…G4. */
function groups(
  totals: readonly number[],
  paces: readonly (readonly number[])[],
  note = '',
): GroupPrescription[] {
  return TRAINING_GROUPS.map((group, i) => ({
    group,
    included: true,
    paces: [...paces[i]],
    totalMeters: miles(totals[i]),
    note,
  }));
}

export const SAMPLE_IDS = {
  thresholdPractice: 'px-2027-07-13',
  progressionPractice: 'px-2027-07-15',
  week: 'wk-2027-07-12',
  season: 'ss-2027',
  foundationBlock: 'bk-2027-p1-b01',
  developmentBlock: 'bk-2027-p1-b02',
  pods: 'pp-2027',
  foundationTemplate: 'tp-summer-foundation',
  sessionTemplate: 'tp-threshold-session',
} as const;

const athleteId = (name: string) => repository.list().find((a) => a.name === name)!.id;
export const adjustmentId = (weekStart: string, athlete: string) => `adj-${weekStart}-${athlete}`;

/** Pods A/B/C per group; athletes split by best 5K within their group (fictional sample assignment). */
function podPlan(): PodPlan {
  const g3: Pod[] = [
    { id: 'A', name: 'Advanced', fiveKTarget: '< 19:45', thresholdPace: '5:35 – 5:45 /mi' },
    { id: 'B', name: 'Development', fiveKTarget: '19:45 – 20:30', thresholdPace: '5:45 – 6:00 /mi' },
    { id: 'C', name: 'Progression', fiveKTarget: '> 20:30', thresholdPace: '6:00 – 6:15 /mi' },
  ];
  const plain: Pod[] = [
    { id: 'A', name: 'Advanced', fiveKTarget: '', thresholdPace: '' },
    { id: 'B', name: 'Development', fiveKTarget: '', thresholdPace: '' },
    { id: 'C', name: 'Progression', fiveKTarget: '', thresholdPace: '' },
  ];
  const pods = Object.fromEntries(
    TRAINING_GROUPS.map((g) => [g, g === 'Girls G3' ? g3 : plain]),
  ) as unknown as PodPlan['pods'];
  const assignments: Record<string, string> = {};
  for (const g of TRAINING_GROUPS) {
    const list = repository
      .list()
      .filter((a) => a.group === g)
      .sort((a, b) => Math.min(...a.races) - Math.min(...b.races));
    list.forEach(
      (a, i) => (assignments[a.id] = ['A', 'B', 'C'][Math.min(2, Math.floor((i * 3) / list.length))]),
    );
  }
  return { title: '2027 pace pods', pods, assignments };
}

const e = (row: string) => row.split('') as Emphasis[];

export const SEASON_2027_COMPETITIONS: readonly Competition[] = [
  {
    id: 'c1',
    name: 'Season Opener',
    date: '2027-08-28',
    priority: 'C',
    purpose: 'Establish initial competitive benchmarks.',
  },
  { id: 'c2', name: 'Developmental Invitational', date: '2027-09-11', priority: 'C' },
  { id: 'c3', name: 'APS Championship', date: '2027-09-29', priority: 'B' },
  { id: 'c4', name: 'Preparatory Invitational', date: '2027-10-16', priority: 'B' },
  { id: 'c5', name: 'Sectional Championship', date: '2027-10-30', priority: 'B' },
  { id: 'c6', name: 'State Championship', date: '2027-11-07', priority: 'A' },
];

/** The 008 sample calendar, kept only to recognise an untouched stored sample and update it. */
const SEASON_2027_COMPETITIONS_008: readonly Competition[] = [
  { id: 'c1', name: 'Season opener', date: '2027-08-28', priority: 'C' },
  { id: 'c2', name: 'Early invitational', date: null, priority: 'C' },
  { id: 'c3', name: 'Conference championship', date: null, priority: 'B' },
  { id: 'c4', name: 'Sectionals', date: '2027-10-30', priority: 'A' },
  { id: 'c5', name: 'State championship', date: '2027-11-06', priority: 'A' },
];

// Founder ruling 10 Dec 2026: the 2026 season pattern on whole 2027 weeks.
const season2027: SeasonPlan = {
  title: '2027 XC season',
  start: '2027-05-31',
  end: '2027-11-07',
  phases: [
    {
      id: 'summer-base',
      name: 'Summer base',
      start: '2027-05-31',
      end: '2027-08-01',
      primary: 'Aerobic capacity',
      secondary: 'Threshold development',
      maintenance: 'Speed and movement quality',
      methods: 'Progressive aerobic volume and controlled quality sessions',
      emphasis: e('PS--MPSM'),
    },
    {
      id: 'pre-competition',
      name: 'Pre-competition',
      start: '2027-08-02',
      end: '2027-08-29',
      primary: 'Threshold and aerobic power',
      secondary: 'Race-specific preparation',
      maintenance: 'Aerobic capacity',
      methods: 'Threshold and CV sessions, long runs, first race exposure',
      emphasis: e('PPSSMSPM'),
    },
    {
      id: 'competition',
      name: 'Competition',
      start: '2027-08-30',
      end: '2027-10-24',
      primary: 'Race-specific development',
      secondary: 'Threshold',
      maintenance: 'Aerobic capacity',
      methods: 'Race-pace work, races as training, recovery between meets',
      emphasis: e('SSPPSMSS'),
    },
    {
      id: 'championship',
      name: 'Championship',
      start: '2027-10-25',
      end: '2027-11-07',
      primary: 'Race sharpening',
      secondary: 'Freshness and recovery',
      maintenance: 'Aerobic capacity',
      methods: 'Reduced volume, short race-pace sessions, full recovery',
      emphasis: e('MMSPSMMP'),
    },
  ],
  // Founder decision 15 Dec 2026: the UX-008 competition calendar (illustrative, not officially verified).
  competitions: SEASON_2027_COMPETITIONS,
  publicationHorizonWeeks: 2,
  objectives: [
    'Build a durable aerobic foundation (summer base)',
    'Develop threshold and aerobic power before racing (pre-competition)',
    'Gain race experience and refine execution (competition)',
    'Perform at the championship meets (championship)',
  ],
};

const foundation: Block = {
  seasonId: 'ss-2027',
  phaseId: 'summer-base',
  name: 'Foundation',
  objective: 'Establish consistent aerobic running and training routines.',
  start: '2027-05-31',
  end: '2027-06-27',
  primary: 'Aerobic capacity',
  secondary: 'Running economy',
  maintenance: 'Speed and movement quality',
  methods: 'Easy aerobic mileage, strides, general strength',
  weeklyFocus: [
    'Return to consistent running',
    'Build easy volume',
    'Add strides and general strength',
    'Absorb and review',
  ],
  stimulus: [e('PPPP'), e('--SS'), e('----'), e('----'), e('MMMM'), e('PPPP'), e('SSSS'), e('MMMP')],
};

const development: Block = {
  seasonId: 'ss-2027',
  phaseId: 'summer-base',
  name: 'Development',
  objective: 'Develop aerobic capacity and threshold.',
  start: '2027-06-28',
  end: '2027-08-01',
  primary: 'Aerobic capacity',
  secondary: 'Threshold development',
  maintenance: 'Speed reserve and running economy',
  methods: 'Aerobic mileage, controlled threshold, strides and long runs',
  weeklyFocus: [
    'Establish consistency and workload tolerance',
    'Progress aerobic capacity and controlled quality',
    'Progress aerobic capacity and controlled quality',
    'Consolidate threshold development',
    'Review adaptation and training response',
  ],
  stimulus: [e('PPPPS'), e('MSSSM'), e('-MMM-'), e('-----'), e('MMMMM'), e('SSSSM'), e('MMMMM'), e('MMMMP')],
};

const tuesday: Practice = {
  title: 'Threshold development',
  date: '2027-07-13',
  focus: { primary: 'Threshold development', secondary: 'Aerobic capacity' },
  objectives: [
    'Hold controlled threshold effort',
    'Even pacing across all reps',
    'Relaxed mechanics under fatigue',
  ],
  components: [
    { id: 'c1', kind: 'warmUp', text: '½ mile easy + mobility', meters: 805 },
    { id: 'c7', kind: 'plyometrics', text: 'Elastic Foundation A', events: 50 },
    {
      id: 'c2',
      kind: 'primary',
      text: 'Group-specific threshold session',
      workout: { ref: { recordId: 'rx-threshold', version: 1 }, copy: threshold },
    },
    { id: 'c3', kind: 'secondary', text: '4 × 100 m strides', meters: 400 },
    { id: 'c4', kind: 'coolDown', text: '2 miles easy', meters: 3219 },
    { id: 'c5', kind: 'strength', text: 'Foundational Strength A', minutes: 30 },
    { id: 'c6', kind: 'recovery', text: 'Post-quality restoration', minutes: 12 },
  ],
  groups: groups([6, 6.5, 6, 7.5, 6.5, 7, 8, 9], [[365], [355], [345], [335], [345], [330], [315], [305]]),
  coachingNotes: 'Threshold is controlled, not a race. Keep the 90 s recovery as an easy jog.',
};

const thursday: Practice = {
  title: 'Aerobic progression',
  date: '2027-07-15',
  focus: { primary: 'Aerobic progression', secondary: 'Threshold development' },
  objectives: ['Progress smoothly from aerobic to threshold effort', 'Finish strong and relaxed'],
  components: [
    { id: 'c1', kind: 'warmUp', text: '1 mile easy + dynamic stretching', meters: 1609 },
    { id: 'c5', kind: 'plyometrics', text: 'Elastic Foundation B', events: 50 },
    {
      id: 'c2',
      kind: 'primary',
      text: 'Three-stage progression',
      workout: { ref: { recordId: 'rx-progression', version: 1 }, copy: progression },
    },
    { id: 'c3', kind: 'coolDown', text: '1 mile easy', meters: 1609 },
    { id: 'c4', kind: 'strength', text: 'Foundational Strength B', minutes: 30 },
    { id: 'c6', kind: 'recovery', text: 'Post-quality recovery', minutes: 12 },
  ],
  groups: groups(
    // Matches each group's Thursday miles in the Week 7 plan.
    [4, 5, 6, 7, 5, 6, 8, 10],
    [
      [380, 365, 350],
      [370, 355, 340],
      [360, 345, 330],
      [350, 335, 320],
      [360, 345, 330],
      [345, 330, 315],
      [330, 315, 300],
      [320, 305, 290],
    ],
  ),
  coachingNotes: 'Quality over time. Each stage should feel a step quicker, never a strain.',
};

const MILEAGE: Record<TrainingGroup, (number | null)[]> = {
  'Girls G1': [3, 6, 3, 4, 2, 5, null],
  'Girls G2': [4, 6.5, 4, 5, 3, 7, null],
  'Girls G3': [5, 6, 5, 6, 4, 8, null],
  'Girls G4': [6, 7.5, 6, 7, 5, 10, null],
  'Boys G1': [4, 6.5, 4, 5, 3, 7, null],
  'Boys G2': [5, 7, 5, 6, 4, 9, null],
  'Boys G3': [7, 8, 7, 8, 5, 11, null],
  'Boys G4': [8, 9, 8, 10, 7, 13, null],
};

const week7: WeekPlan = {
  title: 'Week 7 · Aerobic capacity development',
  weekStart: '2027-07-12',
  objectives: {
    primary: 'Aerobic capacity',
    secondary: 'Threshold development',
    maintenance: 'Speed and movement quality',
  },
  days: [
    {
      focus: 'Aerobic development',
      intensity: 'easy',
      strength: false,
      supplemental: 'Strides · mobility',
      practiceId: null,
      sessions: { recovery: { name: 'Restoration', minutes: 10 } },
    },
    {
      focus: 'Threshold development',
      intensity: 'quality',
      strength: true,
      supplemental: 'Strength A',
      practiceId: SAMPLE_IDS.thresholdPractice,
    },
    {
      focus: 'Aerobic endurance',
      intensity: 'easy',
      strength: false,
      supplemental: 'Mobility',
      practiceId: null,
      sessions: { recovery: { name: 'Restoration', minutes: 10 } },
    },
    {
      focus: 'Aerobic progression',
      intensity: 'quality',
      strength: true,
      supplemental: 'Strength B',
      practiceId: SAMPLE_IDS.progressionPractice,
    },
    {
      focus: 'Aerobic restoration',
      intensity: 'easy',
      strength: false,
      supplemental: 'Mobility · recovery',
      practiceId: null,
      // 70 prescribed + 4 optional recovery minutes in the week (locked 06.14 design).
      sessions: { recovery: { name: 'Restoration', minutes: 11, optionalMinutes: 4 } },
    },
    {
      focus: 'Long run',
      intensity: 'endurance',
      strength: false,
      supplemental: 'Post-run recovery',
      practiceId: null,
      sessions: { recovery: { name: 'Restoration', minutes: 15 } },
    },
    {
      focus: 'Rest',
      intensity: 'rest',
      strength: false,
      supplemental: 'No prescribed running',
      practiceId: null,
    },
  ],
  mileage: MILEAGE,
};

export function sampleVersions(): PlanVersion[] {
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
  const tue = publish(
    schedule(
      authorize(
        submitForReview(
          validate(createDraft(SAMPLE_IDS.thresholdPractice, tuesday, asst, AT, 'practice'), asst, AT),
          asst,
          AT,
        ),
        head,
        AT,
      ),
      tuesday.date,
      head,
      AT,
    ),
    head,
    AT,
  );
  const thu = submitForReview(
    validate(createDraft(SAMPLE_IDS.progressionPractice, thursday, asst, AT, 'practice'), asst, AT),
    asst,
    AT,
  );
  const wk = createDraft(SAMPLE_IDS.week, week7, head, AT, 'week');
  const ss = submitForReview(
    validate(createDraft(SAMPLE_IDS.season, season2027, head, AT, 'season'), head, AT),
    head,
    AT,
  );
  const b1 = authorize(
    submitForReview(
      validate(createDraft(SAMPLE_IDS.foundationBlock, foundation, asst, AT, 'block'), asst, AT),
      asst,
      AT,
    ),
    head,
    AT,
  );
  const b2 = createDraft(SAMPLE_IDS.developmentBlock, development, asst, AT, 'block');
  const pp = authorize(
    submitForReview(validate(createDraft(SAMPLE_IDS.pods, podPlan(), head, AT, 'pods'), head, AT), head, AT),
    head,
    AT,
  );
  const riley = athleteId('Riley Hayes');
  const nora = athleteId('Nora Hayes');
  const adj1: Adjustment = {
    athleteId: riley,
    group: 'Girls G3',
    weekId: SAMPLE_IDS.week,
    weekStart: '2027-07-12',
    reason: 'Returning from illness',
    days: [{ day: 1, kind: 'modify', miles: 5, note: 'Four reps instead of five' }],
  };
  const adj2: Adjustment = {
    athleteId: nora,
    group: 'Girls G3',
    weekId: SAMPLE_IDS.week,
    weekStart: '2027-07-12',
    reason: 'Shin soreness',
    days: [{ day: 3, kind: 'restrict', miles: null, note: 'Cross-train 40 min instead of running' }],
  };
  const policy = adjustmentPolicy('Girls G3');
  const a1 = authorize(
    submitForReview(
      validate(
        createDraft(adjustmentId('2027-07-12', riley), adj1, asst, AT, 'adjustment'),
        asst,
        AT,
        policy,
      ),
      asst,
      AT,
      policy,
    ),
    asst,
    AT,
    policy,
  );
  const a2 = createDraft(adjustmentId('2027-07-12', nora), adj2, asst, AT, 'adjustment');
  const t1Content: Template<'block'> = {
    name: 'Summer foundation block',
    description: 'Four weeks to return to consistent running before development work.',
    category: 'block',
    appliesTo: 'All groups',
    source: { recordId: SAMPLE_IDS.foundationBlock, version: 1 },
    content: foundation,
  };
  const t2Content: Template<'practice'> = {
    name: 'Threshold session (5 × 1000)',
    description: 'Group-paced threshold practice with plyometrics, strength and recovery.',
    category: 'practice',
    appliesTo: 'All groups',
    source: { recordId: SAMPLE_IDS.thresholdPractice, version: 1 },
    content: tuesday,
  };
  const t1 = authorize(
    submitForReview(
      validate(createDraft(SAMPLE_IDS.foundationTemplate, t1Content, head, AT, 'template'), head, AT),
      head,
      AT,
    ),
    head,
    AT,
  );
  const t2 = createDraft(SAMPLE_IDS.sessionTemplate, t2Content, asst, AT, 'template');
  return [p1, p2, p3, p4, tue, thu, wk, ss, b1, b2, pp, a1, a2, t1, t2];
}

/** Adds any sample record this browser doesn't have yet (008.2 browsers get the 008.3 samples). */
export async function ensureSamples(repo: PlanningRepository) {
  for (const v of sampleVersions()) {
    const stored = await repo.versions(v.recordId);
    if (stored.length === 0) await repo.save(v);
    else if (isUntouched008Season(stored, v)) await repo.save(v);
  }
}

/**
 * 011-C.1 sample update: a browser that stored the 008 season sample and never changed it gets the
 * UX-008 calendar. Only the unchanged sample version (same history, not locked) is replaced; a season
 * the coach edited or revised is left exactly as it is.
 */
function isUntouched008Season(stored: readonly PlanVersion[], sample: PlanVersion) {
  if (sample.kind !== 'season' || stored.length !== 1) return false;
  const v = stored[0];
  return (
    v.kind === 'season' &&
    v.state === sample.state &&
    v.history.length === sample.history.length &&
    JSON.stringify((v.content as SeasonPlan).competitions) === JSON.stringify(SEASON_2027_COMPETITIONS_008)
  );
}
