import { Suspense } from 'react';
import { PracticeBuilder } from '../../../components/planning/practice-builder';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.05" />
      <PageIntro title="06.05 Practice Builder" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <PracticeBuilder />
      </Suspense>
    </>
  );
}
