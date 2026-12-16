import { Suspense } from 'react';
import { TeamFinance } from '../../../components/operations/finance';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Team Finance" />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <TeamFinance />
      </Suspense>
    </>
  );
}
