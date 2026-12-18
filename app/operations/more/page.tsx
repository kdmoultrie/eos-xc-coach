import { Suspense } from 'react';
import { MoreSection } from '../../../components/operations/sections';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'More'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <MoreSection />
      </Suspense>
    </>
  );
}
