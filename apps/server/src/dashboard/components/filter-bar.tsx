import { Popover } from '@base-ui/react/popover';
import { ChevronLeft, Plus, Search, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import {
  type Dim,
  type Filter,
  OPS,
  type Op,
  type Scope,
} from '../../shared/types';
import { useMetrics } from '../api';
import { DIM_GROUPS, DIM_LABELS, display, OP_LABELS } from '../dims';
import { compact } from '../format';

const SEARCH_ICON = (
  <Search
    aria-hidden="true"
    className="pointer-events-none absolute top-2.5 left-3 size-3.75 text-muted"
  />
);

const FIELD =
  'h-8.5 w-full rounded-lg bg-card pr-2.5 pl-8.5 shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-muted focus-visible:shadow-[inset_0_0_0_2px_var(--accent)]';

function DimPicker({ onPick }: { onPick: (dim: Dim) => void }) {
  const [query, setQuery] = useState('');
  const groups = DIM_GROUPS.map(
    ([group, dims]) =>
      [
        group,
        dims.filter((d) =>
          DIM_LABELS[d].toLowerCase().includes(query.toLowerCase()),
        ),
      ] as const,
  ).filter(([, dims]) => dims.length > 0);
  return (
    <>
      <div className="relative p-2.5 shadow-[0_1px_0_var(--line)]">
        <span className="relative block">
          {SEARCH_ICON}
          <input
            autoFocus
            aria-label="Search dimensions"
            placeholder="Filter by…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={FIELD}
          />
        </span>
      </div>
      <div className="max-h-85 overflow-auto p-1.5">
        {groups.map(([group, dims]) => (
          <div key={group}>
            <div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
              {group}
            </div>
            {dims.map((dim) => (
              <button
                key={dim}
                onClick={() => onPick(dim)}
                className="flex h-8.5 w-full cursor-pointer items-center rounded-md px-2.5 text-left hover:bg-hover"
              >
                {DIM_LABELS[dim]}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function ValuePicker({
  scope,
  dim,
  onBack,
  onApply,
}: {
  scope: Scope;
  dim: Dim;
  onBack: () => void;
  onApply: (filter: Filter) => void;
}) {
  const [op, setOp] = useState<Op>('eq');
  const [value, setValue] = useState('');
  const { data: suggestions = [] } = useMetrics(
    scope,
    dim,
    6,
    value.trim() || undefined,
  );
  const metric = dim === 'event' || dim === 'prop' ? 'events' : 'visitors';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onApply({ dim, op, value: value.trim() });
  };

  return (
    <form onSubmit={submit}>
      <div className="flex items-center gap-1.5 p-2 shadow-[0_1px_0_var(--line)]">
        <button
          type="button"
          aria-label="Back to dimensions"
          onClick={onBack}
          className="btn w-8 justify-center px-0"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="font-semibold">{DIM_LABELS[dim]}</span>
      </div>
      <div className="flex flex-col gap-3 p-3">
        <div role="group" aria-label="Operator" className="seg w-full">
          {OPS.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={o === op}
              onClick={() => setOp(o)}
              className="flex-1 px-1.5"
            >
              {OP_LABELS[o]}
            </button>
          ))}
        </div>
        <span className="relative block">
          {SEARCH_ICON}
          <input
            autoFocus
            aria-label="Value"
            placeholder="Value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={FIELD}
          />
        </span>
        <div className="-mx-1 flex flex-col gap-px">
          {suggestions.map((row) => (
            <button
              key={row.value}
              type="button"
              onClick={() => onApply({ dim, op, value: row.value })}
              className="flex h-8.5 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left hover:bg-hover"
            >
              <span className="min-w-0 flex-1 truncate">
                {display(dim, row.value).label}
              </span>
              <span className="text-xs text-muted tabular-nums">
                {compact(row[metric])}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2 px-3 py-2.5 shadow-[0_-1px_0_var(--line)]">
        <Popover.Close type="button" className="btn">
          Cancel
        </Popover.Close>
        <button
          type="submit"
          disabled={!value.trim()}
          className="btn bg-accent text-white"
        >
          Apply filter
        </button>
      </div>
    </form>
  );
}

function AddFilter({
  scope,
  onAdd,
}: {
  scope: Scope;
  onAdd: (filter: Filter) => void;
}) {
  const [open, setOpen] = useState(false);
  const [dim, setDim] = useState<Dim | null>(null);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setDim(null);
      }}
    >
      <Popover.Trigger className="btn h-7.5 border border-dashed border-line text-muted hover:text-fg">
        <Plus className="size-3.5" />
        Add filter
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" className="z-50">
          <Popover.Popup className="popup w-85 max-w-[calc(100vw-32px)] overflow-hidden rounded-xl outline-none">
            {dim ? (
              <ValuePicker
                scope={scope}
                dim={dim}
                onBack={() => setDim(null)}
                onApply={(filter) => {
                  onAdd(filter);
                  setOpen(false);
                  setDim(null);
                }}
              />
            ) : (
              <DimPicker onPick={setDim} />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function FilterBar({
  scope,
  filters,
  onChange,
}: {
  scope: Scope;
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((filter, i) => {
        const label = display(filter.dim, filter.value).label;
        return (
          <span
            key={`${filter.dim}:${filter.op}:${filter.value}`}
            className="surface inline-flex h-7.5 items-center gap-1.5 rounded-lg pr-1 pl-2.5 text-[13px]"
          >
            <span className="text-muted">{DIM_LABELS[filter.dim]}</span>
            <span className="text-muted">{OP_LABELS[filter.op]}</span>
            <span className="max-w-60 truncate font-semibold">{label}</span>
            <button
              aria-label={`Remove filter ${DIM_LABELS[filter.dim]} ${OP_LABELS[filter.op]} ${label}`}
              onClick={() => onChange(filters.filter((_, j) => j !== i))}
              className="flex size-5.5 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg"
            >
              <X className="size-3.5" />
            </button>
          </span>
        );
      })}
      <AddFilter
        scope={scope}
        onAdd={(filter) => onChange([...filters, filter])}
      />
      {filters.length > 0 && (
        <button onClick={() => onChange([])} className="btn h-7.5 text-muted">
          Clear all
        </button>
      )}
    </div>
  );
}
