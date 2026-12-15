import { Suspense } from 'react';
import { Benchmarks } from '../../../components/competition/analysis';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Competitive Benchmarks" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <Benchmarks />
      </Suspense>
    </>
  );
}
