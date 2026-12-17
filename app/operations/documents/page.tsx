import { Suspense } from 'react';
import { DocumentsAgreements } from '../../../components/operations/documents';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Documents & Agreements'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <DocumentsAgreements />
      </Suspense>
    </>
  );
}
