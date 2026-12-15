import { Suspense } from 'react';
import { IntelligenceCommand } from '../../components/intelligence/command';
import { PageIntro } from '../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Coaching Intelligence" />
      <Suspense fallback={<p>Loading…</p>}>
        <IntelligenceCommand />
      </Suspense>
    </>
  );
}
