import { Suspense } from 'react';
import { Championship } from '../../../components/competition/analysis';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Championship Intelligence" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <Championship />
      </Suspense>
    </>
  );
}
