import { Popover } from '@base-ui/react/popover';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';

import {
  customRange,
  dateKey,
  parseKey,
  PRESETS,
  type Preset,
  rangeLabel,
  spanLabel,
  stepRange,
} from '../state';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Draft = { start: string; end: string | null };

const monthStart = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

const shiftMonth = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth() + n, 1);

function Month({
  month,
  draft,
  today,
  onPick,
}: {
  month: Date;
  draft: Draft;
  today: string;
  onPick: (key: string) => void;
}) {
  const lead = (month.getDay() + 6) % 7;
  const count = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const end = draft.end ?? draft.start;
  return (
    <div className="flex flex-col gap-2">
      <div className="text-center text-[13px] font-semibold">
        {month.toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        })}
      </div>
      <div className="grid grid-cols-[repeat(7,32px)] gap-y-0.5">
        {WEEKDAYS.map((day, i) => (
          <div
            key={i}
            className="flex h-6 items-center justify-center text-[11px] font-semibold text-muted"
          >
            {day}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = dateKey(
            new Date(month.getFullYear(), month.getMonth(), i + 1),
          );
          const isStart = key === draft.start;
          const isEnd = key === end;
          const inside = key > draft.start && key < end;
          return (
            <button
              key={key}
              disabled={key > today}
              onClick={() => onPick(key)}
              aria-label={parseKey(key).toLocaleDateString()}
              aria-pressed={isStart || isEnd}
              className={`h-8 cursor-pointer text-[13px] tabular-nums disabled:cursor-default disabled:opacity-40 ${
                isStart || isEnd
                  ? `bg-accent text-white ${isStart ? 'rounded-l-lg' : ''} ${isEnd ? 'rounded-r-lg' : ''}`
                  : inside
                    ? 'bg-accent-soft'
                    : 'rounded-lg hover:bg-hover'
              } ${key === today ? 'font-bold' : ''}`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DateRange({
  range,
  from,
  to,
  now,
  onChange,
}: {
  range: string;
  from: number;
  to: number;
  now: number;
  onChange: (range: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({ start: '', end: null });
  const [month, setMonth] = useState(() => monthStart(to - 1));
  const today = dateKey(new Date(now));

  const reset = () => {
    setDraft({
      start: dateKey(new Date(from)),
      end: dateKey(new Date(to - 1)),
    });
    setMonth(monthStart(to - 1));
  };

  const pick = (key: string) =>
    setDraft((d) =>
      d.end !== null || !d.start
        ? { start: key, end: null }
        : key < d.start
          ? { start: key, end: d.start }
          : { start: d.start, end: key },
    );

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="surface flex items-center rounded-lg">
      <button
        aria-label="Previous period"
        onClick={() => onChange(stepRange(from, to, -1))}
        className="btn w-8 justify-center rounded-r-none px-0"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span aria-hidden="true" className="h-5 w-px bg-line" />
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) reset();
          setOpen(next);
        }}
      >
        <Popover.Trigger className="btn rounded-none">
          <Calendar className="size-3.75 text-muted" />
          <span>{rangeLabel(range)}</span>
          <span className="hidden font-normal text-muted tabular-nums sm:inline">
            {spanLabel(from, to)}
          </span>
          <ChevronDown className="size-3.5 text-muted" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={8} align="end" className="z-50">
            <Popover.Popup className="popup flex max-w-[calc(100vw-32px)] flex-wrap overflow-hidden rounded-xl outline-none">
              <div className="flex w-46 flex-col gap-px p-1.5 shadow-[1px_0_0_var(--line)]">
                {(Object.keys(PRESETS) as Preset[]).map((preset) => (
                  <button
                    key={preset}
                    onClick={() => choose(preset)}
                    aria-pressed={preset === range}
                    className="flex h-8 cursor-pointer items-center rounded-md px-2.5 text-left hover:bg-hover aria-pressed:bg-accent-soft aria-pressed:font-medium aria-pressed:text-accent-text"
                  >
                    {PRESETS[preset]}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-4 px-5 py-4">
                <div className="relative flex flex-wrap gap-7">
                  <button
                    aria-label="Previous month"
                    onClick={() => setMonth((m) => shiftMonth(m, -1))}
                    className="btn absolute -top-1 left-0 size-7 justify-center px-0"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    aria-label="Next month"
                    disabled={shiftMonth(month, 1).getTime() > now}
                    onClick={() => setMonth((m) => shiftMonth(m, 1))}
                    className="btn absolute -top-1 right-0 size-7 justify-center px-0"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                  <Month
                    month={shiftMonth(month, -1)}
                    draft={draft}
                    today={today}
                    onPick={pick}
                  />
                  <Month
                    month={month}
                    draft={draft}
                    today={today}
                    onPick={pick}
                  />
                </div>
                <div className="flex items-center gap-2 pt-3 shadow-[0_-1px_0_var(--line)]">
                  <span className="mr-auto text-[13px] tabular-nums">
                    {draft.start &&
                      spanLabel(
                        +parseKey(draft.start),
                        +parseKey(draft.end ?? draft.start) + 1,
                      )}
                  </span>
                  <Popover.Close className="btn">Cancel</Popover.Close>
                  <button
                    onClick={() =>
                      choose(customRange(draft.start, draft.end ?? draft.start))
                    }
                    className="btn bg-accent text-white"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <span aria-hidden="true" className="h-5 w-px bg-line" />
      <button
        aria-label="Next period"
        disabled={to >= now}
        onClick={() => onChange(stepRange(from, to, 1))}
        className="btn w-8 justify-center rounded-l-none px-0"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
