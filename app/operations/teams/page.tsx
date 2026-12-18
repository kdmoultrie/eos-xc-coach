import { Suspense } from 'react';
import { TeamsSection } from '../../../components/operations/sections';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Teams'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <TeamsSection />
      </Suspense>
    </>
  );
}
