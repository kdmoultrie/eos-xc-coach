import { Suspense } from 'react';
import { PhysicalsClearance } from '../../../components/operations/clearance';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Physicals & Clearance'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <PhysicalsClearance />
      </Suspense>
    </>
  );
}
