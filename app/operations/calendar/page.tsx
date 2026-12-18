import { Suspense } from 'react';
import { OperationalCalendar } from '../../../components/operations/tools';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Operational Calendar'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <OperationalCalendar />
      </Suspense>
    </>
  );
}
