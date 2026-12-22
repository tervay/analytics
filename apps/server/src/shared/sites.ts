// Browser sites map to the hostnames allowed to send events from a page.
// Server sites have no hostnames: browser ingest rejects them, and only Workers
// bound to the ServerEvents entrypoint can write to them.
export const SITES: ReadonlyMap<string, readonly string[]> = new Map([
  ['recalc', ['reca.lc', 'www.reca.lc']],
  ['recalc-mcp', []],
  ['frc-registration-changes', ['frc-registration-changes.vercel.app']],
  ['vendordiff', ['vendordiff.com', 'www.vendordiff.com']],
]);

export const SERVER_SITES: ReadonlySet<string> = new Set(['recalc-mcp']);
