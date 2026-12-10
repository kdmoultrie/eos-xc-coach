import { Suspense } from 'react';
import { PlanningDashboard } from '../../../components/planning/dashboard';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.01" />
      <PageIntro title="06.01 Planning & Programming Dashboard" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <PlanningDashboard />
      </Suspense>
    </>
  );
}
