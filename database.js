import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export async function openDatabase(url, dir = 'data') {
  let query, close;
  if (url) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 8000, query_timeout: 12000 });
    pool.on('error', e => console.error('Postgres:', e.code));
    query = async (sql, args = []) => {
      let n = 0;
      return (await pool.query(sql.replace(/\?/g, () => '$' + ++n), args)).rows;
    };
    close = () => pool.end();
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(join(dir, 'chat.sqlite'));
    db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
    query = async (sql, args = []) => db.prepare(sql).all(...args);
    close = () => db.close();
  }
  const key = url ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  await query('CREATE TABLE IF NOT EXISTS messages(id '+key+', token TEXT UNIQUE NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0)');
  const fields = 'id, body, created';
  const add = async (token, body, created) => (await query(
    'INSERT INTO messages(token,body,created) VALUES (?,?,?) ON CONFLICT(token) DO NOTHING RETURNING '+fields,
    [token, body, created]
  ))[0];
  // Soft deletion keeps retry tokens unique, including after removing the welcome messages.
  if (process.env.WELCOME !== 'off') {
    const welcome = [
      'Fala, galera! Boas-vindas ao meu chat 👋',
      'Vou mandar os avisos e as novidades por aqui. Fiquem de olho! 👀',
      'Ativem o som no sininho pra não perder nenhuma mensagem 🔔'
    ];
    const start = Date.now();
    for (const [i, body] of welcome.entries()) {
      await add('welcome-'+i, body, new Date(start - (2-i)*60000).toISOString());
    }
  }
  return {
    add, close,
    health: () => query('SELECT 1'),
    async remove(id) {
      return (await query("UPDATE messages SET removed=1, body='' WHERE id=? AND removed=0 RETURNING id", [id])).length;
    },
    history(before = 2147483647) {
      return query('SELECT '+fields+' FROM messages WHERE removed=0 AND id<? ORDER BY id DESC LIMIT 101', [before]);
    },
    saved(ids) {
      if (!ids.length) return [];
      return query('SELECT '+fields+' FROM messages WHERE removed=0 AND id IN ('+ids.map(()=>'?').join(',')+') ORDER BY id', ids);
    }
  };
}
