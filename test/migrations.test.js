
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, migrate } from '../server/db.js';

const migrationsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'server',
  'migrations',
);

test('migration restores existing notes into content', () => {
  const db = openDb(':memory:');

  try {
    const files = readdirSync(migrationsDir).sort();

    const migration001 = files.find((file) => file.startsWith('001'));
    const migration002 = files.find((file) => file.startsWith('002'));

    assert.ok(migration001, '001 migration must exist');
    assert.ok(migration002, '002 migration must exist');

    db.exec(`
      CREATE TABLE schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    db.exec(readFileSync(join(migrationsDir, migration001), 'utf8'));
    db.exec(readFileSync(join(migrationsDir, migration002), 'utf8'));

    db.prepare(`
      INSERT INTO schema_migrations (name, applied_at)
      VALUES (?, ?), (?, ?)
    `).run(migration001, '2026-01-01', migration002, '2026-01-01');

    db.prepare(`
      INSERT INTO users (id, name, email, role, team)
      VALUES (1, 'Test User', 'test@example.com', 'member', 'sales')
    `).run();

    db.prepare(`
      INSERT INTO leads (id, name, email, message)
      VALUES (1, 'Test Lead', 'lead@example.com', 'Test message')
    `).run();

    db.prepare(`
      INSERT INTO notes (lead_id, author_id, body)
      VALUES (1, 1, 'My original note')
    `).run();

    migrate(db);

    const note = db.prepare(
      'SELECT body, content FROM notes WHERE id = 1',
    ).get();

    assert.equal(note.body, 'My original note');
    assert.equal(note.content, 'My original note');

    assert.deepEqual(migrate(db), []);
  } finally {
    db.close();
  }
});
