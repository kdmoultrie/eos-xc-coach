import { Suspense } from 'react';
import { OperationalIntelligence } from '../../../components/operations/intelligence';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Operational Intelligence'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <OperationalIntelligence />
      </Suspense>
    </>
  );
}
