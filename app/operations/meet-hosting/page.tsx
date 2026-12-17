import { Suspense } from 'react';
import { MeetHosting } from '../../../components/operations/hosting';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Meet Hosting" />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <MeetHosting />
      </Suspense>
    </>
  );
}
