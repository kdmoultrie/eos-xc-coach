// Read-only repository over the fictional fixtures. Presentation code reads athletes only
// through this interface, so a governed EIP-backed implementation can replace it later.
import type { Athlete, TrainingGroup } from './domain/types';
import { athletes } from './data';

export interface AthleteRepository {
  list(): readonly Athlete[];
  get(id: string): Athlete | undefined;
  groups(): readonly TrainingGroup[];
}

export const fixtureRepository: AthleteRepository = {
  list: () => athletes,
  get: (id) => athletes.find((a) => a.id === id),
  groups: () => Array.from(new Set(athletes.map((a) => a.group))).sort(),
};

export const repository: AthleteRepository = fixtureRepository;
