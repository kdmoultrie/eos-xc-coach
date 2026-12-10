import { PlannedDestination } from '../../components/planned';
import { TodaysPractice } from '../../components/planning/published';
import { PageIntro } from '../../components/shell';
import { SNAPSHOT_DATE } from '../../lib/snapshot';

export default function PracticePage() {
  return (
    <>
      <PageIntro title="Practice" />
      <TodaysPractice date={SNAPSHOT_DATE} />
      <PlannedDestination id="practice" />
    </>
  );
}
