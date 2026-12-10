import { Suspense } from 'react';
import { SeasonPlanner } from '../../../components/planning/season-planner';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.02" />
      <PageIntro title="06.02 Season Planner" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <SeasonPlanner />
      </Suspense>
    </>
  );
}
