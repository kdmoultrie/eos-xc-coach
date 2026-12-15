import { Suspense } from 'react';
import { DecisionOutcomes } from '../../../components/intelligence/outcomes';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Decision Outcomes" />
      <Suspense fallback={<p>Loading…</p>}>
        <DecisionOutcomes />
      </Suspense>
    </>
  );
}
