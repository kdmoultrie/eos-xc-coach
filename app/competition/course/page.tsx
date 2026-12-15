import { Suspense } from 'react';
import { CourseIntelligence } from '../../../components/competition/course';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Course Intelligence" />
      <Suspense fallback={<p>Loading competition records…</p>}>
        <CourseIntelligence />
      </Suspense>
    </>
  );
}
