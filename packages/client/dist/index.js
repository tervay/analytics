import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals';
const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'];
const pageTitle = () => document.title.slice(0, 500);
const externalReferrer = () => {
    try {
        const url = new URL(document.referrer);
        return url.hostname === location.hostname ? '' : url.origin + url.pathname;
    }
    catch {
        return '';
    }
};
export function createAnalytics({ site, endpoint, enabled = true, }) {
    if (!enabled || typeof window === 'undefined' || navigator.webdriver) {
        return { track: () => { }, destroy: () => { } };
    }
    const send = (payload) => {
        const body = JSON.stringify(payload);
        if (navigator.sendBeacon?.(endpoint, body))
            return;
        void fetch(endpoint, { method: 'POST', body, keepalive: true }).catch(() => { });
    };
    let page = { id: '', path: '', engaged: 0, scroll: 0, sentScroll: 0 };
    let activeSince;
    let vitalsId = '';
    let vitals = {};
    const isVisible = () => document.visibilityState === 'visible';
    const settle = () => {
        if (activeSince !== undefined)
            page.engaged += Date.now() - activeSince;
        activeSince = isVisible() ? Date.now() : undefined;
    };
    const measureScroll = () => {
        const height = Math.max(document.documentElement.scrollHeight, 1);
        const percent = Math.round(((scrollY + innerHeight) / height) * 100);
        page.scroll = Math.max(page.scroll, Math.min(100, percent));
    };
    const flushVitals = () => {
        if (Object.keys(vitals).length === 0)
            return;
        send({
            kind: 'engage',
            site,
            id: vitalsId,
            engagedMs: 0,
            scroll: 0,
            vitals,
        });
        vitals = {};
    };
    const flush = () => {
        settle();
        const engagedMs = Math.round(page.engaged);
        const withVitals = page.id === vitalsId && Object.keys(vitals).length > 0;
        if (engagedMs > 0 || page.scroll > page.sentScroll || withVitals) {
            send({
                kind: 'engage',
                site,
                id: page.id,
                engagedMs,
                scroll: page.scroll,
                title: pageTitle(),
                ...(withVitals && { vitals }),
            });
            if (withVitals)
                vitals = {};
        }
        page.engaged = 0;
        page.sentScroll = page.scroll;
        flushVitals();
    };
    const pageview = (referrer) => {
        const { hostname, pathname, search } = location;
        page = {
            id: crypto.randomUUID(),
            path: pathname,
            engaged: 0,
            scroll: 0,
            sentScroll: 0,
        };
        activeSince = isVisible() ? Date.now() : undefined;
        measureScroll();
        const query = new URLSearchParams(search);
        const utm = {};
        for (const key of UTM_KEYS) {
            const value = query.get(`utm_${key}`);
            if (value)
                utm[key] = value;
        }
        const { connection } = navigator;
        send({
            kind: 'pageview',
            site,
            id: page.id,
            hostname,
            path: pathname,
            title: pageTitle(),
            referrer,
            utm,
            screen: `${screen.width}x${screen.height}`,
            viewport: innerWidth,
            language: navigator.language,
            colorScheme: window.matchMedia?.('(prefers-color-scheme: dark)').matches
                ? 'dark'
                : 'light',
            connection: connection?.effectiveType,
            touch: navigator.maxTouchPoints > 0,
        });
    };
    const track = (name, props) => {
        send({ kind: 'event', site, name, path: location.pathname, props });
    };
    const onNavigate = () => {
        if (location.pathname === page.path)
            return;
        flush();
        pageview('');
    };
    const onVisibility = () => {
        if (isVisible())
            activeSince = Date.now();
        else
            flush();
    };
    const onClick = (event) => {
        const link = event.target?.closest?.('a');
        if (!link?.href)
            return;
        const url = new URL(link.href);
        if (url.protocol.startsWith('http') && url.hostname !== location.hostname) {
            track('$outbound', { domain: url.hostname });
        }
    };
    const { pushState, replaceState } = history;
    history.pushState = (...args) => {
        pushState.apply(history, args);
        onNavigate();
    };
    history.replaceState = (...args) => {
        replaceState.apply(history, args);
        onNavigate();
    };
    pageview(externalReferrer());
    vitalsId = page.id;
    const report = (key) => (metric) => {
        vitals[key] = metric.value;
        if (!isVisible())
            flushVitals();
    };
    onLCP(report('lcp'));
    onINP(report('inp'));
    onCLS(report('cls'));
    onFCP(report('fcp'));
    onTTFB(report('ttfb'));
    window.addEventListener('popstate', onNavigate);
    window.addEventListener('scroll', measureScroll, { passive: true });
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);
    return {
        track,
        destroy: () => {
            history.pushState = pushState;
            history.replaceState = replaceState;
            window.removeEventListener('popstate', onNavigate);
            window.removeEventListener('scroll', measureScroll);
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', onVisibility);
            document.removeEventListener('click', onClick, true);
            document.removeEventListener('auxclick', onClick, true);
        },
    };
}
