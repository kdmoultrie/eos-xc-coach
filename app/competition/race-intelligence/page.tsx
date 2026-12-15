import { Suspense } from 'react';
import { RaceIntelligence } from '../../../components/competition/race-intelligence';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Race Intelligence" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <RaceIntelligence />
      </Suspense>
    </>
  );
}
