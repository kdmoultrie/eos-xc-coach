import { Suspense } from 'react';
import { ProgramLibrary } from '../../../components/planning/library';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.15" />
      <PageIntro title="06.15 Program Library" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <ProgramLibrary />
      </Suspense>
    </>
  );
}
