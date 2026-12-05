export const DAY_MS = 86_400_000;
const SESSION_GAP_MS = 30 * 60_000;

export const utcMonth = (ms: number) => new Date(ms).toISOString().slice(0, 7);

let cachedSalt: { month: string; salt: string } | undefined;

export async function monthlySalt(
  db: D1Database,
  month: string,
): Promise<string> {
  if (cachedSalt?.month === month) return cachedSalt.salt;
  const salt = await db
    .prepare(
      'INSERT INTO salts (month, salt) VALUES (?1, ?2) ON CONFLICT (month) DO UPDATE SET salt = salt RETURNING salt',
    )
    .bind(month, crypto.randomUUID())
    .first<string>('salt');
  if (!salt) throw new Error(`no salt for ${month}`);
  cachedSalt = { month, salt };
  return salt;
}

export const dropExpiredSalts = (db: D1Database, now: number) =>
  db.prepare('DELETE FROM salts WHERE month < ?').bind(utcMonth(now)).run();

export async function visitorHash(...parts: string[]): Promise<string> {
  const data = new TextEncoder().encode(parts.join('\n'));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest.slice(0, 8), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export async function sessionFor(
  db: D1Database,
  visitor: string,
  now: number,
): Promise<string> {
  const last = await db
    .prepare(
      'SELECT session FROM events WHERE visitor = ? AND ts > ? ORDER BY ts DESC LIMIT 1',
    )
    .bind(visitor, now - SESSION_GAP_MS)
    .first<string>('session');
  return last ?? crypto.randomUUID();
}
