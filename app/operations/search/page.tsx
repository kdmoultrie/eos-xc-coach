import { Suspense } from 'react';
import { OperationsSearch } from '../../../components/operations/tools';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Search'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <OperationsSearch />
      </Suspense>
    </>
  );
}
