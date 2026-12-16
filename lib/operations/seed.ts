// 011-O.4 fictional equipment records for review (no real assets, owners or inspections are asserted).
import type { Category, EquipmentBook, Item, SizeStock } from './equipment';

const SEED_AT = '2027-06-01T15:00:00.000Z';
const SEED = { by: 'coach-head', at: SEED_AT };

function item(id: string, name: string, category: Category, o: Partial<Item> & { total?: number }): Item {
  const tracking = o.tracking ?? ((o.total ?? 1) > 1 ? 'quantity' : 'serialized');
  return {
    id,
    name,
    category,
    tracking,
    total: o.total ?? 1,
    unusable: o.unusable ?? 0,
    owner: o.owner ?? 'Empower Athletics',
    program: o.program ?? 'Cross Country',
    location: o.location ?? 'Track equipment room',
    lifecycle: 'active',
    custody: o.custody ?? 'storage',
    condition: o.condition ?? 'serviceable',
    inspectionRequired: o.inspectionRequired ?? false,
    inspection: o.inspection ?? (o.inspectionRequired ? 'current' : 'notApplicable'),
    lastInspection: o.lastInspection,
    maintenance: o.maintenance ?? 'none',
    hold: o.hold,
    checkouts: o.checkouts ?? [],
    reservations: o.reservations ?? [],
    unitCostCents: o.unitCostCents ?? null,
    replacementCents: o.replacementCents ?? null,
    history: [{ ...SEED, action: 'Registered', detail: 'Fictional review record' }, ...(o.history ?? [])],
  };
}

const sizes = (rows: [string, number, number, number][]): SizeStock[] =>
  rows.map(([size, onHand, reserved, unusable]) => ({ size, onHand, reserved, unusable }));

export function sampleEquipment(): EquipmentBook {
  return {
    id: 'equipment',
    seededAt: SEED_AT,
    items: [
      item('EQ-000101', 'Electronic timing system A', 'performance', {
        program: 'Shared resources',
        location: 'Performance laboratory',
        inspectionRequired: true,
        lastInspection: '2027-06-20',
        unitCostCents: 240000,
        replacementCents: 270000,
        reservations: [
          {
            id: 'rv-1',
            date: '2027-07-15',
            start: '10:00',
            end: '12:00',
            setupMinutes: 15,
            purpose: 'Acceleration testing',
            quantity: 1,
            status: 'confirmed',
            ...SEED,
          },
          {
            id: 'rv-2',
            date: '2027-07-15',
            start: '16:00',
            end: '18:00',
            setupMinutes: 15,
            purpose: 'Sprint development',
            quantity: 1,
            status: 'confirmed',
            ...SEED,
          },
        ],
      }),
      item('EQ-000102', 'Electronic timing system B', 'performance', {
        program: 'Shared resources',
        location: 'Performance laboratory',
        inspectionRequired: true,
        inspection: 'overdue',
        lastInspection: '2026-11-02',
        unitCostCents: 240000,
        replacementCents: 270000,
      }),
      item('EQ-000110', 'Team tents', 'competition', {
        total: 3,
        unitCostCents: 45000,
        replacementCents: 48000,
      }),
      item('EQ-000111', 'Competition radios', 'competition', { total: 8, unitCostCents: 9000 }),
      item('EQ-000112', 'Finish chute flags', 'competition', { total: 40, unusable: 3 }),
      item('EQ-000113', 'First-aid supply kits', 'competition', {
        total: 2,
        inspectionRequired: true,
        inspection: 'due',
        lastInspection: '2027-01-10',
      }),
      item('EQ-000120', 'Starting blocks', 'training', {
        total: 12,
        program: 'Track & Field',
        inspectionRequired: true,
        lastInspection: '2027-05-30',
        unitCostCents: 18000,
      }),
      item('EQ-000121', 'Training hurdles', 'training', {
        total: 20,
        unusable: 1,
        program: 'Track & Field',
        unitCostCents: 11000,
      }),
      item('EQ-000122', 'Wickets', 'training', { total: 24, program: 'Shared resources' }),
      item('EQ-000123', 'Resistance sled 1', 'training', {
        program: 'Shared resources',
        inspectionRequired: true,
        lastInspection: '2027-06-15',
        unitCostCents: 35000,
      }),
      item('EQ-000124', 'Resistance sled 2', 'training', {
        program: 'Shared resources',
        inspectionRequired: true,
        lastInspection: '2027-06-15',
        unitCostCents: 35000,
        hold: { reason: 'Reported frayed harness strap', by: 'coach-asst', at: '2027-07-09T21:10:00.000Z' },
        history: [
          {
            by: 'coach-asst',
            at: '2027-07-09T21:10:00.000Z',
            action: 'Safety hold placed',
            detail: 'Reported frayed harness strap',
          },
        ],
      }),
      item('EQ-000130', 'GPS watches', 'performance', {
        total: 10,
        location: 'Coaches office',
        checkouts: [
          {
            holder: 'avery',
            holderName: 'Avery Carter',
            quantity: 1,
            due: '2027-07-10',
            purpose: 'Summer mileage',
            by: 'coach-asst',
            at: '2027-06-28T20:00:00.000Z',
          },
          {
            holder: 'sydney',
            holderName: 'Sydney Reed',
            quantity: 1,
            due: '2027-07-24',
            purpose: 'Summer mileage',
            by: 'coach-asst',
            at: '2027-07-01T20:00:00.000Z',
          },
        ],
      }),
      item('EQ-000140', 'Compression recovery system', 'recovery', {
        location: 'Recovery room',
        maintenance: 'inService',
        condition: 'damaged',
        unitCostCents: 120000,
        history: [
          {
            by: 'coach-head',
            at: '2027-07-05T14:00:00.000Z',
            action: 'Maintenance',
            detail: 'In service: external repair request',
          },
        ],
      }),
      item('EQ-000150', 'Relay batons', 'training', { total: 24, program: 'Track & Field' }),
      item('EQ-000160', 'Cones', 'consumables', {
        total: 60,
        program: 'Shared resources',
        checkouts: [
          {
            holder: 'coach-asst',
            holderName: 'Assistant Coach',
            quantity: 10,
            due: '2027-07-20',
            purpose: 'Group drills',
            by: 'coach-asst',
            at: '2027-07-12T13:00:00.000Z',
          },
        ],
      }),
    ],
    uniformGarments: [
      {
        garment: 'Competition singlet',
        sizes: sizes([
          ['XS', 4, 0, 0],
          ['S', 9, 1, 0],
          ['M', 11, 0, 1],
          ['L', 6, 0, 0],
          ['XL', 3, 0, 0],
          ['XXL', 1, 0, 0],
        ]),
      },
      {
        garment: 'Competition shorts',
        sizes: sizes([
          ['XS', 5, 0, 0],
          ['S', 10, 0, 0],
          ['M', 9, 0, 0],
          ['L', 7, 0, 1],
          ['XL', 2, 0, 0],
          ['XXL', 1, 0, 0],
        ]),
      },
      {
        garment: 'Team warm-up jacket',
        sizes: sizes([
          ['XS', 2, 0, 0],
          ['S', 6, 0, 0],
          ['M', 8, 2, 0],
          ['L', 5, 0, 0],
          ['XL', 2, 0, 0],
          ['XXL', 0, 0, 0],
        ]),
      },
    ],
    issues: [
      {
        id: 'ui-1',
        athleteId: 'avery',
        garment: 'Competition singlet',
        size: 'S',
        tag: 'UN-0082',
        returnRequired: true,
        by: 'coach-head',
        at: '2027-06-02T15:00:00.000Z',
      },
      {
        id: 'ui-2',
        athleteId: 'avery',
        garment: 'Competition shorts',
        size: 'S',
        tag: 'UN-0114',
        returnRequired: true,
        by: 'coach-head',
        at: '2027-06-02T15:00:00.000Z',
      },
      {
        id: 'ui-3',
        athleteId: 'sydney',
        garment: 'Competition singlet',
        size: 'M',
        tag: 'UN-0090',
        returnRequired: true,
        by: 'coach-head',
        at: '2027-06-02T15:00:00.000Z',
      },
    ],
    counts: [],
  };
}
