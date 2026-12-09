// Fictional review fixtures (EEF-007 baseline values, unchanged). Not real athletes.
// Built once and frozen; nothing mutates this list at runtime.
import type { Athlete, TrainingGroup } from './domain/types';

const named: Athlete[] = [
  {
    id: 'avery',
    name: 'Avery Carter',
    group: 'Girls G3',
    races: [1206, 1192, 1175, 1180, 1164],
    sessions: [24, 25],
    pace: [20, 22],
    attendance: [16, 17],
    miles: [32.6, 34],
    strength: [60, 60],
    recovery: [62, 74],
  },
  {
    id: 'jordan',
    name: 'Jordan Mitchell',
    group: 'Boys G4',
    races: [1040, 1028, 1010, 1002],
    sessions: [23, 25],
    pace: [21, 24],
    attendance: [17, 17],
    miles: [54, 56],
    strength: [55, 60],
    recovery: [65, 74],
  },
  {
    id: 'sydney',
    name: 'Sydney Reed',
    group: 'Girls G2',
    races: [1390, 1365, 1338],
    sessions: [19, 25],
    pace: [15, 22],
    attendance: [15, 17],
    miles: [23, 28],
    strength: [45, 60],
    recovery: [50, 74],
  },
];

const GROUPS: readonly TrainingGroup[] = [
  'Girls G1',
  'Girls G2',
  'Girls G3',
  'Girls G4',
  'Boys G1',
  'Boys G2',
  'Boys G3',
  'Boys G4',
];
const MILE_TARGETS = [21, 28, 34, 41, 28, 35, 46, 56];
const BASE_5K = [1600, 1450, 1250, 1140, 1350, 1200, 1080, 1000];
const FIRST = ['Emma', 'Lucas', 'Morgan', 'Ethan', 'Riley', 'Noah', 'Taylor', 'Casey', 'Alex'];
const LAST = ['Hayes', 'Rivera', 'Ellis', 'Brooks', 'Bennett'];

// 45 additional generated review records (same formula as the EEF-007 baseline).
const generated: Athlete[] = Array.from({ length: 45 }, (_, i) => {
  const target = MILE_TARGETS[i % 8];
  const base = BASE_5K[i % 8] + Math.floor(i / 8) * 13;
  return {
    id: `demo-${i + 1}`,
    name: `${FIRST[i % 9]} ${LAST[Math.floor(i / 9)]}`,
    group: GROUPS[i % 8],
    races: [base + 40, base + 25, base + 12, base],
    sessions: [20 + (i % 6), 25],
    pace: [17 + (i % 6), 24],
    attendance: [14 + (i % 4), 17],
    miles: [Math.round(target * (0.85 + (i % 4) * 0.05) * 10) / 10, target],
    strength: [45 + (i % 4) * 5, 60],
    recovery: [50 + (i % 5) * 5, 74],
  };
});

export const athletes: readonly Athlete[] = Object.freeze([...named, ...generated]);
