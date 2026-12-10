import { Suspense } from 'react';
import Link from 'next/link';
import { WorkoutBuilder } from '../../../components/planning/workout-builder';
import { PageIntro } from '../../../components/shell';

export default function WorkoutBuilderPage() {
  return (
    <>
      <Link className="back-link" href="/planning/">
        ← Planning & Programming
      </Link>
      <PageIntro title="06.06 Workout Builder" />
      <Suspense fallback={<p>Loading planning records…</p>}>
        <WorkoutBuilder />
      </Suspense>
    </>
  );
}
