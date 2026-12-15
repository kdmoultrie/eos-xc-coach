import { Suspense } from 'react';
import { MeetPreparation } from '../../../components/competition/meet-prep';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Meet Preparation" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <MeetPreparation />
      </Suspense>
    </>
  );
}
