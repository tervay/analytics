import { Menu } from '@base-ui/react/menu';
import {
  Activity,
  ChartNoAxesColumn,
  Check,
  ChevronsUpDown,
  Gauge,
  LayoutDashboard,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';

import { SITES } from '../../shared/sites';
import { useRealtime } from '../api';
import { SITE_IDS, type State, type View } from '../state';
import { type Theme, useTheme } from '../theme';
import { LiveDot } from './live-dot';

const NAV: { view: View; label: string; icon: typeof Activity }[] = [
  { view: 'overview', label: 'Overview', icon: LayoutDashboard },
  { view: 'vitals', label: 'Vitals', icon: Gauge },
  { view: 'realtime', label: 'Realtime', icon: Activity },
];

const THEMES: { theme: Theme; label: string; icon: typeof Sun }[] = [
  { theme: 'light', label: 'Light theme', icon: Sun },
  { theme: 'system', label: 'System theme', icon: Monitor },
  { theme: 'dark', label: 'Dark theme', icon: Moon },
];

const SiteTile = ({ id }: { id: string }) => (
  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-press text-[13px] font-bold uppercase">
    {id.charAt(0)}
  </span>
);

export function Sidebar({
  state,
  update,
}: {
  state: State;
  update: (patch: Partial<State>) => void;
}) {
  const [theme, setTheme] = useTheme();
  const live = useRealtime(state.site).data?.active;

  return (
    <aside className="flex flex-wrap items-center gap-3 bg-side px-3 py-3 shadow-[0_1px_0_var(--line)] md:sticky md:top-0 md:h-dvh md:w-58 md:shrink-0 md:flex-col md:flex-nowrap md:items-stretch md:gap-5 md:py-4 md:shadow-[1px_0_0_var(--line)]">
      <div className="flex h-8 items-center gap-2.5 px-2">
        <span className="flex size-6.5 items-center justify-center rounded-md bg-accent text-white">
          <ChartNoAxesColumn className="size-4" strokeWidth={2.4} />
        </span>
        <span className="text-[15px] font-[650] tracking-[-0.01em]">
          Analytics
        </span>
      </div>

      <Menu.Root>
        <Menu.Trigger className="btn surface h-12 gap-2.5 px-2.5 md:w-full">
          <SiteTile id={state.site} />
          <span className="flex min-w-0 flex-col items-start leading-4">
            <span className="font-semibold">{state.site}</span>
            <span className="text-xs font-normal text-muted">
              {SITES.get(state.site)?.[0]}
            </span>
          </span>
          <ChevronsUpDown className="ml-auto size-4 text-muted" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner sideOffset={6} align="start" className="z-50">
            <Menu.Popup className="popup min-w-(--anchor-width) rounded-xl p-1.5 outline-none">
              {SITE_IDS.map((id) => (
                <Menu.Item
                  key={id}
                  onClick={() => update({ site: id, filters: [] })}
                  className="flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 outline-none data-highlighted:bg-hover"
                >
                  <SiteTile id={id} />
                  <span className="font-medium">{id}</span>
                  {id === state.site && (
                    <Check className="ml-auto size-4 text-accent" />
                  )}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <nav aria-label="Main" className="flex gap-0.5 md:flex-col">
        {NAV.map(({ view, label, icon: Icon }) => (
          <button
            key={view}
            onClick={() => update({ view })}
            aria-current={state.view === view ? 'page' : undefined}
            className="group flex h-8.5 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 font-medium text-muted transition-colors hover:bg-hover hover:text-fg aria-[current=page]:bg-press aria-[current=page]:text-fg"
          >
            <Icon className="size-4.5 group-aria-[current=page]:text-accent" />
            {label}
            {view === 'realtime' && live !== undefined && (
              <span className="ml-auto inline-flex items-center gap-1.5 pl-2 text-xs tabular-nums text-muted">
                <LiveDot />
                {live}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div
        role="group"
        aria-label="Theme"
        className="seg ml-auto md:mt-auto md:ml-0"
      >
        {THEMES.map(({ theme: value, label, icon: Icon }) => (
          <button
            key={value}
            aria-label={label}
            aria-pressed={theme === value}
            onClick={() => setTheme(value)}
            className="md:flex-1"
          >
            <Icon className="size-3.75" />
          </button>
        ))}
      </div>
    </aside>
  );
}
