import { Suspense } from 'react';
import { PostRaceReview } from '../../../components/competition/post-race';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title="Post-Race Review" />
      <Suspense fallback={<p>Loading…</p>}>
        <PostRaceReview />
      </Suspense>
    </>
  );
}
