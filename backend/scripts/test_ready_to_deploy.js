/**
 * Trip checks, daily database copies, and serving the built app from the API.
 * Uses its own temporary database and folders.
 * Run: node scripts/test_ready_to_deploy.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'commute-deploy-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(scratch, 'test.db');

const { createApp } = require('../app');
const config = require('../config');
const { db, closeConnection } = require('../db/database');
const { backupDatabase, KEEP } = require('../services/backupService');

let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed += 1;
  console.log(`  ok ${name}`);
};

(async () => {
  // A stand-in for the frontend build
  const site = path.join(scratch, 'dist');
  fs.mkdirSync(path.join(site, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(site, 'index.html'), '<title>app</title>');
  fs.writeFileSync(path.join(site, '404.html'), 'not here');
  fs.writeFileSync(path.join(site, 'assets', 'a.js'), '1');
  fs.writeFileSync(path.join(site, '_headers'), "/*\n  Content-Security-Policy: default-src 'self'\n  X-Frame-Options: DENY\n\n/assets/*\n  Cache-Control: x\n");
  config.frontendDir = site;

  const server = createApp({ serveFrontend: true }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (body) => fetch(`${base}/api/trip-checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  try {
    await test('a trip check is stored without any map pin', async () => {
      const response = await send({ trip: 'Airoli [19.15000,72.99000] → Thane: Trans-Harbour', shownFare: 10, paidFare: 15 });
      assert.strictEqual(response.status, 201);
      const row = db.prepare('SELECT * FROM trip_checks').get();
      assert.strictEqual(row.trip, 'Airoli  → Thane: Trans-Harbour');
      assert.strictEqual(row.paid_fare, 15);
      assert.strictEqual(row.took_minutes, null);
    });

    await test('it needs a fare or a time, and takes nothing else', async () => {
      assert.strictEqual((await send({ trip: 'Airoli → Thane' })).status, 400);
      assert.strictEqual((await send({ trip: 'Airoli → Thane', paidFare: -1 })).status, 400);
      assert.strictEqual((await send({ trip: 'Airoli → Thane', paidFare: 10, email: 'a@b.c' })).status, 400);
    });

    await test('only an administrator can read them', async () => {
      assert.strictEqual((await fetch(`${base}/api/trip-checks`)).status, 401);
    });

    await test('the built app is served with its own page policy', async () => {
      const page = await fetch(`${base}/`);
      assert.strictEqual(page.status, 200);
      assert.match(await page.text(), /<title>app/);
      assert.strictEqual(page.headers.get('content-security-policy'), "default-src 'self'");
      assert.match((await fetch(`${base}/assets/a.js`)).headers.get('cache-control'), /immutable/);
      assert.strictEqual((await fetch(`${base}/nowhere`)).status, 404);
    });

    await test('the API keeps its stricter policy and its own replies', async () => {
      const api = await fetch(`${base}/api/nowhere`);
      assert.strictEqual(api.status, 404);
      assert.match(api.headers.get('content-security-policy'), /default-src 'none'/);
      assert.match(api.headers.get('content-type'), /json/);
    });

    await test('one database copy a day, a week of them kept', () => {
      const dbPath = process.env.DATABASE_PATH;
      for (let day = 1; day <= KEEP + 3; day += 1) {
        assert.ok(backupDatabase(db, dbPath, new Date(Date.UTC(2027, 0, day))));
      }
      assert.strictEqual(backupDatabase(db, dbPath, new Date(Date.UTC(2027, 0, KEEP + 3))), null);
      const copies = fs.readdirSync(path.join(scratch, 'backups'));
      assert.strictEqual(copies.length, KEEP);
      assert.ok(copies.includes('auto-2027-01-10.db') && !copies.includes('auto-2027-01-01.db'));
    });

    console.log(`\n${passed} tests passed`);
  } finally {
    server.close();
    closeConnection();
    fs.rmSync(scratch, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
