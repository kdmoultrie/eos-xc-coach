import { Suspense } from 'react';
import { StaffCredentials } from '../../../components/operations/staff';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Staff & Credentials" />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <StaffCredentials />
      </Suspense>
    </>
  );
}
