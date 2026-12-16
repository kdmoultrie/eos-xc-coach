import { Suspense } from 'react';
import { TravelLogistics } from '../../../components/operations/travel';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Travel & Logistics'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <TravelLogistics />
      </Suspense>
    </>
  );
}
