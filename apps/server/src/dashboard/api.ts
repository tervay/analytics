import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type {
  Dim,
  MetricRow,
  Realtime,
  Scope,
  Series,
  Summary,
  Unit,
  VitalDim,
  VitalRow,
} from '../shared/types';

const TZ = -new Date().getTimezoneOffset();

async function get<T>(
  path: string,
  params: Record<string, string | number | undefined>,
): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const res = await fetch(`/api/${path}?${search}`);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

const scopeParams = ({ site, from, to, filters }: Scope) => ({
  site,
  from,
  to,
  filters: filters.length ? JSON.stringify(filters) : undefined,
});

export const useSummary = (scope: Scope) =>
  useQuery({
    queryKey: ['summary', scope],
    queryFn: () => get<Summary>('summary', scopeParams(scope)),
    placeholderData: keepPreviousData,
  });

export const useSeries = (scope: Scope, unit: Unit) =>
  useQuery({
    queryKey: ['series', scope, unit],
    queryFn: () =>
      get<Series>('series', { ...scopeParams(scope), unit, tz: TZ }),
    placeholderData: keepPreviousData,
  });

export const useMetrics = (
  scope: Scope,
  dim: Dim,
  limit: number,
  search?: string,
) =>
  useQuery({
    queryKey: ['metrics', scope, dim, limit, search],
    queryFn: () =>
      get<MetricRow[]>('metrics', {
        ...scopeParams(scope),
        dim,
        limit,
        search,
      }),
    placeholderData: (previous, query) =>
      query?.queryKey[2] === dim && query.queryKey[4] === search
        ? previous
        : undefined,
  });

export const useVitals = (scope: Scope, limit: number, dim?: VitalDim) =>
  useQuery({
    queryKey: ['vitals', scope, limit, dim],
    queryFn: () =>
      get<VitalRow[]>('vitals', { ...scopeParams(scope), limit, dim }),
    placeholderData: (previous, query) =>
      query?.queryKey[3] === dim ? previous : undefined,
  });

export const useRealtime = (site: string) =>
  useQuery({
    queryKey: ['realtime', site],
    queryFn: () => get<Realtime>('realtime', { site }),
    refetchInterval: 5000,
  });
