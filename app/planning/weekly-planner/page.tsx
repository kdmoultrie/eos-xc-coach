import { Suspense } from 'react';
import { WeeklyPlanner } from '../../../components/planning/weekly-planner';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.04" />
      <PageIntro title="06.04 Weekly Planner" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <WeeklyPlanner />
      </Suspense>
    </>
  );
}
