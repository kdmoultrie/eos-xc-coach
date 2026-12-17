// The Operations destination's 15 areas (EOS-TA-001 §3), grouped as approved. Areas are contextual to
// Operations, not global navigation. Available areas have a page; the rest show their package.
export interface OperationsArea {
  readonly id: string;
  readonly name: string;
  readonly pkg: string;
  readonly href?: string;
  readonly note?: string;
}

export const OPERATIONS_GROUPS: readonly {
  readonly name: string;
  readonly areas: readonly OperationsArea[];
}[] = [
  {
    name: 'Command center',
    areas: [
      { id: 'home', name: 'Operations Home', pkg: 'TA-001', href: '/operations/' },
      {
        id: 'intelligence',
        name: 'Operational Intelligence',
        pkg: 'TA-014',
        href: '/operations/intelligence/',
      },
    ],
  },
  {
    name: 'Team administration',
    areas: [
      {
        id: 'registration',
        name: 'Registration & Compliance',
        pkg: 'TA-002',
        href: '/operations/registration/',
      },
      { id: 'clearance', name: 'Physicals & Clearance', pkg: 'TA-003', href: '/operations/clearance/' },
      { id: 'finance', name: 'Team Finance', pkg: 'TA-004', href: '/operations/finance/' },
      {
        id: 'documents',
        name: 'Documents & Agreements',
        pkg: 'TA-013',
        href: '/operations/documents/',
      },
    ],
  },
  {
    name: 'Team resources',
    areas: [
      { id: 'equipment', name: 'Equipment & Inventory', pkg: 'TA-005', href: '/operations/equipment/' },
      { id: 'staff', name: 'Staff & Credentials', pkg: 'TA-010', href: '/operations/staff/' },
      { id: 'facilities', name: 'Facilities & Scheduling', pkg: 'TA-011', href: '/operations/facilities/' },
    ],
  },
  {
    name: 'Competition operations',
    areas: [
      {
        id: 'competition',
        name: 'Competition Management',
        pkg: 'TA-007',
        href: '/competition/',
        note: 'In Competition',
      },
      { id: 'travel', name: 'Travel & Logistics', pkg: 'TA-006', href: '/operations/travel/' },
      { id: 'hosting', name: 'Meet Hosting', pkg: 'TA-008', href: '/operations/meet-hosting/' },
    ],
  },
  {
    name: 'Team engagement',
    areas: [
      {
        id: 'volunteers',
        name: 'Volunteers & Family Support',
        pkg: 'TA-009',
        href: '/operations/volunteers/',
      },
      {
        id: 'communication',
        name: 'Team Communication',
        pkg: 'TA-012',
        href: '/operations/communication/',
      },
    ],
  },
  { name: 'Management', areas: [{ id: 'settings', name: 'Operations Settings', pkg: 'TA-001' }] },
];

export const ALL_AREAS = OPERATIONS_GROUPS.flatMap((g) => g.areas);
