export type Props = Record<string, string | number | boolean | undefined>;
export type EventMap = Record<string, Props | undefined>;
export type Vitals = Partial<Record<'lcp' | 'inp' | 'cls' | 'fcp' | 'ttfb', number>>;
export type Utm = Partial<Record<'source' | 'medium' | 'campaign' | 'term' | 'content', string>>;
export type PageviewPayload = {
    kind: 'pageview';
    site: string;
    id: string;
    hostname: string;
    path: string;
    title?: string;
    referrer: string;
    utm: Utm;
    screen: string;
    viewport: number;
    language: string;
    colorScheme: 'light' | 'dark';
    connection?: string;
    touch: boolean;
};
export type EngagePayload = {
    kind: 'engage';
    site: string;
    id: string;
    engagedMs: number;
    scroll: number;
    title?: string;
    vitals?: Vitals;
};
export type EventPayload = {
    kind: 'event';
    site: string;
    name: string;
    path: string;
    props?: Props;
};
export type Payload = PageviewPayload | EngagePayload | EventPayload;
export type AnalyticsOptions = {
    site: string;
    endpoint: string;
    enabled?: boolean;
};
export type TrackArgs<E extends EventMap> = {
    [K in keyof E & string]: E[K] extends undefined ? [name: K] : [name: K, props: E[K]];
}[keyof E & string];
export type Analytics<E extends EventMap> = {
    track(...args: TrackArgs<E>): void;
    destroy(): void;
};
export declare function createAnalytics<E extends EventMap>({ site, endpoint, enabled, }: AnalyticsOptions): Analytics<E>;
