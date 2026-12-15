import { Suspense } from 'react';
import { TrainingResponse } from '../../../components/intelligence/training-response';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Training Response" />
      <Suspense fallback={<p>Loading…</p>}>
        <TrainingResponse />
      </Suspense>
    </>
  );
}
