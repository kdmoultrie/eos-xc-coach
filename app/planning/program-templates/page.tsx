import { Suspense } from 'react';
import { ProgramTemplates } from '../../../components/planning/templates';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.13" />
      <PageIntro title="06.13 Program Templates" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <ProgramTemplates />
      </Suspense>
    </>
  );
}
