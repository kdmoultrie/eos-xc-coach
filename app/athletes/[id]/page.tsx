import { notFound } from 'next/navigation';
import { AthleteProfile } from '../../../components/profile';
import { PageIntro } from '../../../components/shell';
import { repository } from '../../../lib/repository';

export const dynamicParams = false;
export function generateStaticParams() {
  return repository.list().map((a) => ({ id: a.id }));
}

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const athlete = repository.get(id);
  if (!athlete) notFound();
  return (
    <>
      <PageIntro title="Athlete performance" />
      <AthleteProfile athlete={athlete} />
    </>
  );
}
