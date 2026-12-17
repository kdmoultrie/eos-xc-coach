import { Suspense } from 'react';
import { VolunteersFamily } from '../../../components/operations/volunteers';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Volunteers & Family Support'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <VolunteersFamily />
      </Suspense>
    </>
  );
}
