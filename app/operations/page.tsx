import { PlannedDestination } from '../../components/planned';
import { PageIntro } from '../../components/shell';

export default function OperationsPage() {
  return (
    <>
      <PageIntro title="Operations" />
      <PlannedDestination id="operations" />
    </>
  );
}
