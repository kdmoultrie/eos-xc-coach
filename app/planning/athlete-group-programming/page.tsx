import { Suspense } from 'react';
import { GroupProgramming } from '../../../components/planning/group-programming';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.07" />
      <PageIntro title="06.07 Athlete & Group Programming" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <GroupProgramming />
      </Suspense>
    </>
  );
}
