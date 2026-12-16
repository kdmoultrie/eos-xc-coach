import { Suspense } from 'react';
import { EquipmentInventory } from '../../../components/operations/equipment';
import { PageIntro } from '../../../components/shell';

export default function Page() {
  return (
    <>
      <PageIntro title={'Equipment & Inventory'} />
      <Suspense fallback={<p>Loading operations records…</p>}>
        <EquipmentInventory />
      </Suspense>
    </>
  );
}
