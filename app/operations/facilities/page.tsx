import { Suspense } from 'react';
import { FacilitiesScheduling } from '../../../components/operations/facilities';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Facilities & Scheduling" />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <FacilitiesScheduling />
      </Suspense>
    </>
  );
}
