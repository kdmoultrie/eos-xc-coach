import { Suspense } from 'react';
import { CompetitionCalendar } from '../../../components/competition/calendar';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Competition Calendar" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <CompetitionCalendar />
      </Suspense>
    </>
  );
}
