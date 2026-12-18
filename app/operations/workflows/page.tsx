import { Suspense } from 'react';
import { WorkflowCenter } from '../../../components/operations/tools';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Workflow Center'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <WorkflowCenter />
      </Suspense>
    </>
  );
}
