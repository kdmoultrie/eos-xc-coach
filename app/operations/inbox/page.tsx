import { Suspense } from 'react';
import { OperationalInbox } from '../../../components/operations/tools';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Operational Inbox'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <OperationalInbox />
      </Suspense>
    </>
  );
}
