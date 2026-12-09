import type { ReactNode } from 'react';
export function Panel({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <article className="panel">
      <div className="panel-heading">
        <h3>{title}</h3>
        {detail && <small>{detail}</small>}
      </div>
      {children}
    </article>
  );
}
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
export function Ring({ value, label }: { value: number | null; label: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="ring">
      <svg
        viewBox="0 0 140 140"
        role="img"
        aria-label={`${label}: ${value === null ? 'Unavailable' : value + ' percent'}`}
      >
        <circle cx="70" cy="70" r="60" fill="none" stroke="var(--line)" strokeWidth="8" />
        {v > 0 && (
          <circle
            cx="70"
            cy="70"
            r="60"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${v * 3.76991} 376.991`}
            transform="rotate(-90 70 70)"
          />
        )}
        {Array.from({ length: 24 }, (_, i) => (
          <line
            key={i}
            x1="70"
            y1="17"
            x2="70"
            y2="21"
            stroke="var(--muted)"
            opacity=".45"
            transform={`rotate(${i * 15} 70 70)`}
          />
        ))}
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
