import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { Issue } from '../../lib/planning/workout';
import { Panel } from '../design';

/** Live rule results for a draft: errors block validation, warnings are for the reviewer. */
export function RulesPanel({ issues, title = 'Rules' }: { issues: readonly Issue[]; title?: string }) {
  return (
    <Panel
      title={title}
      icon={<AlertTriangle size={18} />}
      detail={issues.length ? `${issues.length} to review` : 'All rules met'}
    >
      {issues.length === 0 ? (
        <p className="rule-ok">
          <CheckCircle2 size={16} aria-hidden="true" /> Ready to validate
        </p>
      ) : (
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k} className={i.level}>
              {i.level === 'error' ? (
                <XCircle size={16} aria-hidden="true" />
              ) : (
                <AlertTriangle size={16} aria-hidden="true" />
              )}
              {i.message}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
