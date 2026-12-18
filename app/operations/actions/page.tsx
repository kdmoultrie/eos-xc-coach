import { Suspense } from 'react';
import { ActionCenter } from '../../../components/operations/tools';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Action Center'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <ActionCenter />
      </Suspense>
    </>
  );
}
