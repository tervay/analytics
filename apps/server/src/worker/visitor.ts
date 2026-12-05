export const DAY_MS = 86_400_000;
const SESSION_GAP_MS = 30 * 60_000;

export const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

let cachedSalt: { day: string; salt: string } | undefined;

export async function dailySalt(db: D1Database, day: string): Promise<string> {
  if (cachedSalt?.day === day) return cachedSalt.salt;
  const salt = await db
    .prepare(
      'INSERT INTO salts (day, salt) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET salt = salt RETURNING salt',
    )
    .bind(day, crypto.randomUUID())
    .first<string>('salt');
  if (!salt) throw new Error(`no salt for ${day}`);
  cachedSalt = { day, salt };
  return salt;
}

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
