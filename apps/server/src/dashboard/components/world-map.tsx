import type { Scope } from '../../shared/types';
import { useMetrics } from '../api';
import { countryName, integer } from '../format';
import world from '../world.json';

const COUNTRIES = 250;

export function WorldMap({
  scope,
  color = 'var(--accent)',
  noun = 'visitors',
}: {
  scope: Scope;
  color?: string;
  noun?: string;
}) {
  const rows = useMetrics(scope, 'country', COUNTRIES).data ?? [];
  const counts = new Map(rows.map((row) => [row.value, row.visitors]));
  const max = Math.max(1, ...counts.values());
  return (
    <svg
      role="img"
      aria-label={`World map shaded by ${noun} per country`}
      viewBox="0 0 960 470"
      className="block h-auto w-full"
    >
      {world.map((shape, i) => {
        const count = counts.get(shape.id);
        return (
          <path
            key={shape.id || i}
            d={shape.d}
            fill={
              count
                ? `color-mix(in srgb, ${color} ${Math.round(18 + 82 * Math.sqrt(count / max))}%, var(--map))`
                : 'var(--map)'
            }
            stroke="var(--card)"
            strokeWidth="0.7"
          >
            {count && (
              <title>{`${countryName(shape.id)}: ${integer(count)} ${noun}`}</title>
            )}
          </path>
        );
      })}
    </svg>
  );
}

export const MapLegend = () => (
  <div className="flex items-center gap-2 self-start text-xs text-muted">
    Fewer
    <span aria-hidden="true" className="flex gap-0.5">
      {[18, 42, 68, 100].map((mix) => (
        <span
          key={mix}
          className="h-2 w-4.5 rounded-xs"
          style={{
            background: `color-mix(in srgb, var(--accent) ${mix}%, var(--map))`,
          }}
        />
      ))}
    </span>
    More
  </div>
);
