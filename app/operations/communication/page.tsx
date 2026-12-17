import { Suspense } from 'react';
import { TeamCommunication } from '../../../components/operations/communication';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Team Communication'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <TeamCommunication />
      </Suspense>
    </>
  );
}
