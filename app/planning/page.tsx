import { PlannedDestination } from '../../components/planned';
import { PageIntro } from '../../components/shell';

export default function PlanningPage() {
  return (
    <>
      <PageIntro title="Planning" />
      <PlannedDestination id="planning" />
    </>
  );
}
