import { Suspense } from 'react';
import { BlockBuilder } from '../../../components/planning/block-builder';
import { PlanningTabs } from '../../../components/planning/tabs';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PlanningTabs current="06.03" />
      <PageIntro title="06.03 Phase & Block Builder" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <BlockBuilder />
      </Suspense>
    </>
  );
}
