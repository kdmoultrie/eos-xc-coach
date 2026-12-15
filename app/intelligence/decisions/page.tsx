import { Suspense } from 'react';
import { DecisionCenter } from '../../../components/intelligence/decisions';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Coaching Decision Center" />
      <Suspense fallback={<p>Loading…</p>}>
        <DecisionCenter />
      </Suspense>
    </>
  );
}
