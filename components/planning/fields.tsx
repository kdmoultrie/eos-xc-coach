'use client';
import { useEffect, useId, useState } from 'react';
import type { Recovery, Rep, Run } from '../../lib/planning/workout';
import { formatClock, fromMiles, optionalNumber, pacePerKm, pacePerMile, parseClock, toMiles } from './units';

/** Text field for m:ss times. Keeps what the coach types; reports seconds once it can be read. */
export function ClockInput({
  label,
  value,
  onChange,
  hint,
  hideLabel = false,
}: {
  label: string;
  value: number | undefined;
  onChange: (s: number | undefined) => void;
  hint?: string;
  /** Keeps the label for screen readers only (table cells with a column heading). */
  hideLabel?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(formatClock(value));
  useEffect(() => {
    // Follow outside changes (another version loaded) without fighting the coach's typing.
    setText((t) => (parseClock(t) === value ? t : formatClock(value)));
  }, [value]);
  const bad = text.trim() !== '' && parseClock(text) === undefined;
  return (
    <label className="field" htmlFor={id}>
      <span className={hideLabel ? 'visually-hidden' : undefined}>{label}</span>
      <input
        id={id}
        inputMode="numeric"
        placeholder={hint ?? 'm:ss'}
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const s = parseClock(e.target.value);
          if (e.target.value.trim() === '') onChange(undefined);
          else if (s !== undefined) onChange(s);
        }}
      />
      {bad && <small className="field-error">Use m:ss, for example 4:15</small>}
    </label>
  );
}

/** Decimal number field that keeps partial input such as "3." while typing. */
export function NumberInput({
  label,
  value,
  onChange,
  unit,
  step = 'any',
  integer = false,
  hideLabel = false,
}: {
  label: string;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  unit?: string;
  step?: string;
  integer?: boolean;
  hideLabel?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    setText((t) => (optionalNumber(t) === value ? t : value === undefined ? '' : String(value)));
  }, [value]);
  const n = optionalNumber(text);
  const bad = text.trim() !== '' && (n === undefined || (integer && !Number.isInteger(n)));
  return (
    <label className="field" htmlFor={id}>
      <span className={hideLabel ? 'visually-hidden' : undefined}>
        {label}
        {unit && <small> ({unit})</small>}
      </span>
      <input
        id={id}
        type="number"
        inputMode={integer ? 'numeric' : 'decimal'}
        step={step}
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange(optionalNumber(e.target.value));
        }}
      />
    </label>
  );
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Continuous run: miles, duration and pace per mile. Any two give the third (shown in the summary). */
export function RunFields({ run, onChange }: { run: Run; onChange: (r: Run) => void }) {
  return (
    <div className="field-row">
      <NumberInput
        label="Distance"
        unit="mi"
        value={run.meters === undefined ? undefined : round(toMiles(run.meters))}
        onChange={(mi) => onChange({ ...run, meters: mi === undefined ? undefined : fromMiles(mi) })}
      />
      <ClockInput
        label="Duration"
        hint="mm:ss"
        value={run.seconds}
        onChange={(s) => onChange({ ...run, seconds: s })}
      />
      <ClockInput
        label="Pace per mile"
        value={run.pace === undefined ? undefined : Math.round(pacePerMile(run.pace))}
        onChange={(s) => onChange({ ...run, pace: s === undefined ? undefined : pacePerKm(s) })}
      />
    </div>
  );
}

export function RepFields({
  rep,
  onChange,
  label = 'Repetition',
}: {
  rep: Rep;
  onChange: (r: Rep) => void;
  label?: string;
}) {
  return (
    <div className="field-row">
      <NumberInput
        label={`${label} distance`}
        unit="m"
        value={rep.meters}
        onChange={(m) => onChange({ ...rep, meters: m })}
      />
      <ClockInput
        label={`${label} target time`}
        value={rep.seconds}
        onChange={(s) => onChange({ ...rep, seconds: s })}
      />
    </div>
  );
}

export function RecoveryFields({
  recovery,
  onChange,
  label = 'Recovery',
}: {
  recovery: Recovery;
  onChange: (r: Recovery) => void;
  label?: string;
}) {
  const id = useId();
  return (
    <div className="field-row">
      <label className="field" htmlFor={id}>
        <span>{label}</span>
        <select
          id={id}
          value={recovery.kind}
          onChange={(e) => {
            const k = e.target.value as Recovery['kind'];
            onChange(
              k === 'none'
                ? { kind: 'none' }
                : k === 'time'
                  ? { kind: 'time', seconds: 90 }
                  : { kind: 'distance', meters: 200 },
            );
          }}
        >
          <option value="time">Time</option>
          <option value="distance">Distance</option>
          <option value="none">None</option>
        </select>
      </label>
      {recovery.kind === 'time' && (
        <ClockInput
          label={`${label} time`}
          value={recovery.seconds}
          onChange={(s) => onChange({ kind: 'time', seconds: s ?? 0 })}
        />
      )}
      {recovery.kind === 'distance' && (
        <>
          <NumberInput
            label={`${label} distance`}
            unit="m"
            value={recovery.meters}
            onChange={(m) => onChange({ ...recovery, meters: m ?? 0 })}
          />
          <ClockInput
            label={`${label} time (optional)`}
            value={recovery.seconds}
            onChange={(s) => onChange({ ...recovery, seconds: s })}
          />
        </>
      )}
    </div>
  );
}
