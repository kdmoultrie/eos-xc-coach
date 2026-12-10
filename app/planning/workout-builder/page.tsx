import { Suspense } from 'react';
import { WorkoutBuilder } from '../../../components/planning/workout-builder';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.06" />
      <PageIntro title="06.06 Workout Builder" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <WorkoutBuilder />
      </Suspense>
    </>
  );
}
