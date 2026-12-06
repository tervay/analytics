import { Globe } from 'lucide-react';

import { SITES } from '../../shared/sites';
import type { Filter } from '../../shared/types';
import { useRealtime } from '../api';
import { Breakdown } from '../components/breakdown';
import { DateRange } from '../components/date-range';
import { FilterBar } from '../components/filter-bar';
import { LiveDot } from '../components/live-dot';
import { PageHeader } from '../components/page-header';
import { Traffic } from '../components/traffic';
import { MapLegend, WorldMap } from '../components/world-map';
import type { Tab } from '../dims';
import {
  defaultUnit,
  scopeOf,
  type State,
  unitAllowed,
  useNow,
  withFilter,
} from '../state';

const CARDS: { label: string; tabs: Tab[] }[] = [
  {
    label: 'Pages',
    tabs: [
      { dim: 'path', label: 'Pages' },
      { dim: 'entry', label: 'Entry' },
      { dim: 'exit', label: 'Exit' },
      { dim: 'title', label: 'Titles' },
    ],
  },
  {
    label: 'Sources',
    tabs: [
      { dim: 'referrer', label: 'Referrers' },
      { dim: 'channel', label: 'Channels' },
      { dim: 'utm_source', label: 'UTM source' },
      { dim: 'utm_campaign', label: 'Campaigns' },
    ],
  },
  {
    label: 'Technology',
    tabs: [
      { dim: 'browser', label: 'Browsers' },
      { dim: 'os', label: 'OS' },
      { dim: 'device', label: 'Devices' },
      { dim: 'viewport', label: 'Viewports' },
      { dim: 'screen', label: 'Screens' },
    ],
  },
  {
    label: 'Environment',
    tabs: [
      { dim: 'language', label: 'Languages' },
      { dim: 'hostname', label: 'Hostnames' },
      { dim: 'color_scheme', label: 'Color scheme' },
      { dim: 'connection', label: 'Connection' },
      { dim: 'touch', label: 'Touch' },
    ],
  },
  {
    label: 'Events',
    tabs: [
      { dim: 'event', label: 'Events' },
      { dim: 'prop', label: 'Outbound links', prefix: '$outbound · domain = ' },
    ],
  },
  {
    label: 'Event properties',
    tabs: [{ dim: 'prop', label: 'Event properties' }],
  },
];

const LOCATION: Tab[] = [
  { dim: 'country', label: 'Countries' },
  { dim: 'region', label: 'Regions' },
  { dim: 'city', label: 'Cities' },
  { dim: 'continent', label: 'Continents' },
];

export function Overview({
  state,
  update,
}: {
  state: State;
  update: (patch: Partial<State>) => void;
}) {
  const now = useNow();
  const scope = scopeOf(state, now);
  const unit =
    state.unit && unitAllowed(state.unit, scope.from, scope.to)
      ? state.unit
      : defaultUnit(scope.from, scope.to);
  const live = useRealtime(state.site).data?.active;
  const addFilter = (filter: Filter) => {
    const filters = withFilter(state.filters, filter);
    if (filters !== state.filters) update({ filters });
  };
  const card = (label: string, tabs: Tab[]) => (
    <section key={label} className="surface flex min-w-0 flex-col rounded-xl">
      <Breakdown scope={scope} label={label} tabs={tabs} onFilter={addFilter} />
    </section>
  );

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={
          <>
            <span className="text-muted">{SITES.get(state.site)?.[0]}</span>
            {live !== undefined && (
              <>
                <span aria-hidden="true" className="text-muted">
                  ·
                </span>
                <button
                  onClick={() => update({ view: 'realtime' })}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium hover:underline"
                >
                  <LiveDot />
                  <span className="tabular-nums">{live}</span> online now
                </button>
              </>
            )}
          </>
        }
      >
        <DateRange
          range={state.range}
          from={scope.from}
          to={scope.to}
          now={now}
          onChange={(range) => update({ range })}
        />
        <button
          aria-pressed={state.compare}
          onClick={() => update({ compare: !state.compare })}
          className="btn surface group"
        >
          <span
            aria-hidden="true"
            className="relative h-4 w-7 rounded-full bg-press shadow-[inset_0_0_0_1px_var(--line)] transition-colors group-aria-pressed:bg-accent group-aria-pressed:shadow-none"
          >
            <span className="absolute top-0.5 left-0.5 size-3 rounded-full bg-white shadow-sm transition-transform group-aria-pressed:translate-x-3" />
          </span>
          Compare
        </button>
      </PageHeader>

      <FilterBar
        scope={scope}
        filters={state.filters}
        onChange={(filters) => update({ filters })}
      />

      <Traffic
        scope={scope}
        unit={unit}
        compare={state.compare}
        onUnit={(next) => update({ unit: next })}
      />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] gap-5">
        {CARDS.slice(0, 2).map((c) => card(c.label, c.tabs))}
        <section className="surface col-span-full flex min-w-0 flex-wrap overflow-hidden rounded-xl">
          <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3 p-5 shadow-[1px_0_0_var(--line)]">
            <div className="flex items-center gap-2">
              <Globe aria-hidden="true" className="size-4 text-muted" />
              <span className="font-semibold">Visitors by country</span>
            </div>
            <WorldMap scope={scope} />
            <MapLegend />
          </div>
          <div className="flex min-w-0 flex-[1_1_360px]">
            <Breakdown
              scope={scope}
              label="Location"
              tabs={LOCATION}
              onFilter={addFilter}
            />
          </div>
        </section>
        {CARDS.slice(2).map((c) => card(c.label, c.tabs))}
      </div>
    </>
  );
}
