/**
 * Regression tests: Supabase account linking and take-down vote identity.
 */
const dbFile = require('path').join(require('os').tmpdir(), `commute-auth-test-${process.pid}.db`);
process.env.DATABASE_PATH = dbFile;
process.on('exit', () => {
  for (const suffix of ['', '-wal', '-shm']) {
    try { require('fs').unlinkSync(dbFile + suffix); } catch {}
  }
});

const assert = require('assert');

let supabaseUser = null;
const supabasePath = require.resolve('../db/supabase');
const realSupabase = require(supabasePath);
require.cache[supabasePath].exports = {
  ...realSupabase,
  getSupabaseClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: supabaseUser }, error: null }),
      signInWithPassword: async () => ({ data: { user: supabaseUser, session: null }, error: null })
    }
  })
};

const { initializeDatabase } = require('../db/database');
if (typeof initializeDatabase === 'function') initializeDatabase();
const controller = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { userRepository } = require('../repositories');
const { getRemovalVoteIdentity } = require('../utils/clientIdentity');

function call(handler, body) {
  return new Promise(resolve => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); return this; },
      cookie() { return this; },
      setHeader() {},
      getHeader() {},
      append() {}
    };
    handler({ body, headers: {}, get() {}, secure: false }, res, error => resolve({ error }));
  });
}

async function run() {
  const email = `regression-${Date.now()}@example.com`;
  const owner = userRepository.create({
    email, password: 'LocalPassw0rd!', full_name: 'Existing Student', college_name: 'Test', role: 'student'
  });

  try {
    supabaseUser = { id: 'sb-1', email, user_metadata: {} };
    let out = await call(controller.supabaseSessionLogin, { access_token: 'x' });
    assert.strictEqual(out.status, 403);
    console.log('PASS unconfirmed Supabase email cannot open an existing account');

    const req = { headers: { authorization: 'Bearer not-an-app-token' }, method: 'GET' };
    const error = await new Promise(resolve => authenticate(req, {}, resolve));
    assert.ok(error);
    assert.ok(!req.user);
    console.log('PASS unconfirmed Supabase bearer token is rejected by the middleware');

    out = await call(controller.login, { email, password: 'OtherPassw0rd!' });
    assert.strictEqual(out.error?.statusCode, 401);
    console.log('PASS password fallback stays closed while the email is unconfirmed');

    supabaseUser.email_confirmed_at = new Date().toISOString();
    out = await call(controller.login, { email, password: 'OtherPassw0rd!' });
    assert.strictEqual(out.status, 200);
    assert.strictEqual(out.body.user.id, owner.id);
    console.log('PASS password fallback reuses the existing account once the email is confirmed');

    out = await call(controller.supabaseSessionLogin, { access_token: 'x' });
    assert.strictEqual(out.body.user.id, owner.id);
    console.log('PASS confirmed Supabase email signs into the existing account');

    const ids = ['token-aaaaaaaa', 'token-bbbbbbbb', 'token-cccccccc']
      .map(t => getRemovalVoteIdentity({ headers: { 'x-user-token': t }, ip: '203.0.113.7' }));
    assert.deepStrictEqual([...new Set(ids)], ['ip:203.0.113.7']);
    assert.strictEqual(getRemovalVoteIdentity({ user: { id: 'u1' }, ip: '203.0.113.7' }), 'user:u1');
    console.log('PASS rotating x-user-token does not create new take-down votes');
  } finally {
    require('../db/connection').getConnection().close?.();
  }
}

run().then(() => process.exit(0), err => { console.error('FAIL', err); process.exit(1); });
