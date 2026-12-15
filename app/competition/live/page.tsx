import { Suspense } from 'react';
import { LiveCompetition } from '../../../components/competition/live';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Live Competition" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <LiveCompetition />
      </Suspense>
    </>
  );
}
