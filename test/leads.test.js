
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('health check responds', async () => {
  const t = await startTestServer();
  try {
    const res = await t.request('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true });
  } finally {
    await t.close();
  }
});

test('enquiry form creates a lead and sends a thank-you email', async () => {
  const t = await startTestServer();
  try {
    const res = await t.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Test Person',
        email: 'test@mail.example',
        message: 'Hello',
      },
    });

    assert.equal(res.status, 201);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});

test('enquiry form rejects a missing email', async () => {
  const t = await startTestServer();
  try {
    const res = await t.request('/api/leads', {
      method: 'POST',
      body: { name: 'A', message: 'Hi' },
    });

    assert.equal(res.status, 400);
  } finally {
    await t.close();
  }
});

test('admin can list leads', async () => {
  const t = await startTestServer();
  try {
    addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

    await t.request('/api/leads', {
      method: 'POST',
      body: { name: 'A', email: 'a@mail.example', message: 'Hi' },
    });

    const res = await t.request('/api/leads', { userId: 1 });

    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
  } finally {
    await t.close();
  }
});

test('leads today count is shared across API instances', async () => {
  const db = (await import('../server/db.js')).openDb(':memory:');

  const first = await startTestServer({ db });
  const second = await startTestServer({ db });

  try {
    await first.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Counter Test',
        email: 'counter@test.example',
        message: 'Testing shared counter',
      },
    });

    const res = await second.request('/api/stats');

    assert.equal(res.status, 200);
    assert.equal(res.body.leadsToday, 1);
  } finally {
    await first.close();
    await second.close();
    db.close();
  }
});

test('duplicate submissions create only one lead and one email', async () => {
  const t = await startTestServer();

  try {
    const body = {
      name: 'Duplicate Test',
      email: 'duplicate@test.example',
      message: 'Testing duplicate submission',
      submission_id: 'test-submission-123',
    };

    const [first, second] = await Promise.all([
      t.request('/api/leads', { method: 'POST', body }),
      t.request('/api/leads', { method: 'POST', body }),
    ]);

    assert.equal(first.status + second.status, 201 + 200);

    const responses = [first, second];
    assert.equal(
      responses.filter((res) => res.body.duplicate === false).length,
      1,
    );
    assert.equal(
      responses.filter((res) => res.body.duplicate === true).length,
      1,
    );

    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});
