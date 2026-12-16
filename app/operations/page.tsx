import Link from 'next/link';
import { OperationsLayout } from '../../components/operations/shared';
import { Panel } from '../../components/design';
import { PageIntro } from '../../components/shell';
import { OPERATIONS_GROUPS } from '../../lib/operations/areas';

export default function OperationsPage() {
  return (
    <>
      <PageIntro title="Operations" />
      <OperationsLayout current="">
        <p className="intel-note" role="note">
          Team Administration &amp; Operations is built one area at a time. Equipment &amp; Inventory and
          Travel &amp; Logistics are available in this review build, with fictional records kept on this
          device.
        </p>
        <div className="ops-areas">
          {OPERATIONS_GROUPS.map((g) => (
            <Panel key={g.name} title={g.name}>
              <ul className="workspaces">
                {g.areas.map((a) => (
                  <li key={a.id} className={a.href ? 'ws-available' : 'ws-planned'}>
                    <span className="ws-code">{a.pkg.replace('TA-0', '')}</span>
                    {a.href ? <Link href={a.href}>{a.name}</Link> : <span>{a.name}</span>}
                    <small>
                      {a.href ? (a.note ? `Available · ${a.note}` : 'Available') : `Planned · ${a.pkg}`}
                    </small>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      </OperationsLayout>
    </>
  );
}
