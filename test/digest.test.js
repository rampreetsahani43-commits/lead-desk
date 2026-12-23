
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow } from '../server/lib/digest.js';

test('digest window uses the previous calendar day in IST', () => {
  const previousTimezone = process.env.TZ;

  try {
    process.env.TZ = 'UTC';

    const now = new Date('2026-12-23T03:30:00.000Z');
    const { ymd, start, end } = digestWindow(now);

    assert.equal(ymd, '2026-12-22');
    assert.equal(start.toISOString(), '2026-12-21T18:30:00.000Z');
    assert.equal(end.toISOString(), '2026-12-22T18:29:59.999Z');
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});
