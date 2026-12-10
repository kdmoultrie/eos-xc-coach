import { Suspense } from 'react';
import { ProgrammingCalendar } from '../../../components/planning/programming-calendar';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.14" />
      <PageIntro title="06.14 Programming Calendar" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <ProgrammingCalendar />
      </Suspense>
    </>
  );
}
