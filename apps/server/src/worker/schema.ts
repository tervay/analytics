import type { Payload } from '@tervay/analytics';
import { z } from 'zod';

const text = (max: number) => z.string().max(max);
const metric = z.number().nonnegative().max(600_000).optional();
const site = text(40);

export const payloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pageview'),
    site,
    id: z.uuid(),
    hostname: text(253),
    path: text(1000),
    title: text(500).optional(),
    referrer: text(2000),
    utm: z.object({
      source: text(200).optional(),
      medium: text(200).optional(),
      campaign: text(200).optional(),
      term: text(200).optional(),
      content: text(200).optional(),
    }),
    screen: text(20),
    viewport: z.int().min(0).max(100_000),
    language: text(35),
    colorScheme: z.enum(['light', 'dark']),
    connection: text(20).optional(),
    touch: z.boolean(),
  }),
  z.object({
    kind: z.literal('engage'),
    site,
    id: z.uuid(),
    engagedMs: z.int().min(0).max(86_400_000),
    scroll: z.int().min(0).max(100),
    title: text(500).optional(),
    vitals: z
      .object({
        lcp: metric,
        inp: metric,
        cls: metric,
        fcp: metric,
        ttfb: metric,
      })
      .optional(),
  }),
  z.object({
    kind: z.literal('event'),
    site,
    name: text(100),
    path: text(1000),
    props: z
      .record(text(40), z.union([text(200), z.number(), z.boolean()]))
      .refine((props) => Object.keys(props).length <= 20)
      .optional(),
  }),
]) satisfies z.ZodType<Payload>;
