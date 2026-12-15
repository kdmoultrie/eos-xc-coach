import { Suspense } from 'react';
import { LineupBuilder } from '../../../components/competition/lineup';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Lineup Builder" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <LineupBuilder />
      </Suspense>
    </>
  );
}
