import { useId, type ReactNode } from 'react';

/** Card surface with a heading row. `icon` and `action` are optional. */
export function Panel({
  title,
  detail,
  icon,
  action,
  className,
  children,
}: {
  title: string;
  detail?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article className={className ? `panel ${className}` : 'panel'}>
      <div className="panel-heading">
        <h3>
          {icon && <span className="panel-icon">{icon}</span>}
          {title}
        </h3>
        {action ?? (detail && <small>{detail}</small>)}
      </div>
      {action && detail && <small className="panel-detail">{detail}</small>}
      {children}
    </article>
  );
}

/** Calibrated meter: track with quarter ticks and a value marker. Unavailable shows a dashed track. */
export function Meter({ label, value, detail }: { label: string; value: number | null; detail: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="meter">
      <div>
        <span>{label}</span>
        <small>{detail}</small>
      </div>
      <div
        className="meter-scale"
        role="img"
        aria-label={`${label}: ${value === null ? 'Unavailable' : value + ' percent'}`}
      >
        <div className={value === null ? 'meter-track unavailable' : 'meter-track'}>
          {value !== null && <div style={{ width: `${v}%` }} />}
        </div>
        {[25, 50, 75, 100].map((t) => (
          <i key={t} style={{ left: `${t}%` }} />
        ))}
        {value !== null && <b style={{ left: `${v}%` }}>{value}</b>}
      </div>
      <strong>{value === null ? '—' : `${value}%`}</strong>
    </div>
  );
}

/** Compact bar row (Coach Home): icon, label and value on one line, bar beneath. */
export function Bar({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: number | null;
  detail?: string;
  icon?: ReactNode;
}) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div
      className="bar"
      role="img"
      aria-label={`${label}: ${value === null ? 'Unavailable' : value + ' percent'}`}
    >
      {icon && <span className="bar-icon">{icon}</span>}
      <span className="bar-label">
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <strong>{value === null ? '—' : `${value}%`}</strong>
      <span className={value === null ? 'bar-track unavailable' : 'bar-track'}>
        {value !== null && <span style={{ width: `${v}%` }} />}
      </span>
    </div>
  );
}

/** Circular percentage gauge. `tone` picks a token colour; unavailable shows an empty ring and a dash. */
export function Ring({
  value,
  label,
  tone,
  size,
}: {
  value: number | null;
  label: string;
  tone?: 1 | 2 | 3 | 4;
  size?: 'sm' | 'md' | 'lg';
}) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const gid = `ring${useId().replace(/:/g, '')}`;
  return (
    <div className={`ring${size ? ' ring-' + size : ''}${tone ? ' tone-' + tone : ''}`}>
      <svg
        viewBox="0 0 140 140"
        role="img"
        aria-label={`${label}: ${value === null ? 'Unavailable' : value + ' percent'}`}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--ring-from)" />
            <stop offset="1" stopColor="var(--ring-to)" />
          </linearGradient>
        </defs>
        <circle cx="70" cy="70" r="60" fill="none" stroke="var(--ring-track)" strokeWidth="10" />
        {v > 0 && (
          <circle
            cx="70"
            cy="70"
            r="60"
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${v * 3.76991} 376.991`}
            transform="rotate(-90 70 70)"
          />
        )}
      </svg>
      <div>
        <strong>
          {value ?? '—'}
          {value !== null && <sup>%</sup>}
        </strong>
        <small>{label}</small>
      </div>
    </div>
  );
}

/** Half-circle index gauge. With no value it shows an empty arc and the reason, never a number. */
export function HalfGauge({
  value,
  label,
  reason,
}: {
  value: number | null;
  label: string;
  reason?: string;
}) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const len = Math.PI * 80;
  return (
    <div className="half-gauge">
      <svg
        viewBox="0 0 200 112"
        role="img"
        aria-label={`${label}: ${value === null ? 'not established' : value}`}
      >
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="var(--ring-track)"
          strokeWidth="16"
          strokeLinecap="round"
        />
        {value !== null && (
          <path
            d="M20 100 A80 80 0 0 1 180 100"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={`${(v / 100) * len} ${len}`}
          />
        )}
      </svg>
      <strong>{value ?? '—'}</strong>
      <span>{label}</span>
      {reason && <small>{reason}</small>}
    </div>
  );
}
