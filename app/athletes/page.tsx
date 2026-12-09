import { Suspense } from 'react';
import { Directory } from '../../components/directory';
import { PageIntro } from '../../components/shell';

export default function AthletesPage() {
  return (
    <>
      <PageIntro title="Athlete directory" />
      <Suspense fallback={<p>Loading athletes…</p>}>
        <Directory />
      </Suspense>
    </>
  );
}
