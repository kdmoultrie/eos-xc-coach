import { CoachHome } from '../components/home';
import { PageIntro } from '../components/shell';

export default function HomePage() {
  return (
    <>
      <PageIntro title="Coaching dashboard" />
      <CoachHome />
    </>
  );
}
