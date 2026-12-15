import { Suspense } from 'react';
import { CompetitionCommand } from '../../components/competition/command';
import { PageIntro } from '../../components/shell';

export default function CompetitionPage() {
  return (
    <>
      <PageIntro title="Competition Command" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <CompetitionCommand />
      </Suspense>
    </>
  );
}
