import { Suspense } from 'react';
import { TeamScoring } from '../../../components/competition/analysis';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Team Scoring" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <TeamScoring />
      </Suspense>
    </>
  );
}
