import { Suspense } from 'react';
import { RegistrationCompliance } from '../../../components/operations/registration';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Registration & Compliance'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <RegistrationCompliance />
      </Suspense>
    </>
  );
}
