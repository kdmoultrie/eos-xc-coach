import { Suspense } from 'react';
import { RaceStrategyBuilder } from '../../../components/competition/race-strategy';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Race Strategy" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <RaceStrategyBuilder />
      </Suspense>
    </>
  );
}
