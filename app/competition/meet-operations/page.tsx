import { Suspense } from 'react';
import { MeetOperations } from '../../../components/competition/meet-ops';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Meet Operations" />
      <Suspense fallback={<p>Loading…</p>}>
        <MeetOperations />
      </Suspense>
    </>
  );
}
