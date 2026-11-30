// Tests for "Forgot password?": who gets which email, and using the emailed link (once, within 30
// minutes, ending every other session). The 3-emails-an-hour cap is in rateLimit.test.js.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { app, pool, request, signUp, refreshCookie } from './helpers.js';
import { sendEmail } from '../services/email.js';

// Nothing is really emailed: the tests read the message the server tried to send.
vi.mock('../services/email.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendEmail: vi.fn(async () => {}),
}));

beforeEach(() => vi.mocked(sendEmail).mockClear());

const forgot = (email) => request(app).post('/api/auth/forgot-password').send({ email });
const reset = (token, new_password) => request(app).post('/api/auth/reset-password').send({ token, new_password });
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

/** The token from the link in the last email sent. */
function tokenFromLastEmail() {
  const { text } = vi.mocked(sendEmail).mock.lastCall[0];
  return text.match(/#token=([\w-]+)/)[1];
}

describe('asking for a reset link', () => {
  it('emails a password account a link, and stores only a hash of it', async () => {
    await signUp({ name: 'Ada Lovelace', email: 'ada@example.com' });
    const res = await forgot('  ADA@example.com ');
    expect(res.status).toBe(202);

    expect(sendEmail).toHaveBeenCalledOnce();
    const message = vi.mocked(sendEmail).mock.lastCall[0];
    expect(message.to.email).toBe('ada@example.com');
    expect(message.subject).toBe('Reset your ResolveIT password');
    expect(message.text).toContain('http://localhost:5173/reset-password#token=');
    expect(message.text).toMatch(/^Hi Ada,/);

    const rows = (await pool.query('SELECT token_hash, expires_at FROM password_reset_tokens')).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toBe(tokenFromLastEmail()); // the raw token isn't stored
    const minutesLeft = (rows[0].expires_at - Date.now()) / 60000;
    expect(minutesLeft).toBeGreaterThan(29);
    expect(minutesLeft).toBeLessThanOrEqual(30);
  });

  it('answers the same for an email with no account, and sends nothing', async () => {
    const res = await forgot('nobody@example.com');
    expect(res.status).toBe(202);
    expect(res.body).toEqual({});
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('reminds a Google-only account to use Google, with no link', async () => {
    const jo = await signUp({ name: 'Jo', email: 'jo@example.com' });
    await pool.query("UPDATE users SET google_id = 'g-1', password_hash = NULL WHERE id = $1", [jo.user.id]);
    expect((await forgot('jo@example.com')).status).toBe(202);
    const message = vi.mocked(sendEmail).mock.lastCall[0];
    expect(message.text).toContain('Sign in with Google');
    expect(message.text).not.toContain('#token=');
    expect((await pool.query('SELECT 1 FROM password_reset_tokens')).rowCount).toBe(0);
  });

  it('sends nothing to a disabled account or a demo account', async () => {
    const jo = await signUp({ email: 'jo@example.com' });
    await pool.query('UPDATE users SET disabled_at = NOW() WHERE id = $1', [jo.user.id]);
    await signUp({ email: 'demo.user@demo.example.com' });
    expect((await forgot('jo@example.com')).status).toBe(202);
    expect((await forgot('demo.user@demo.example.com')).status).toBe(202);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('refuses something that is not an email address', async () => {
    expect((await forgot('not-an-email')).status).toBe(400);
    expect((await request(app).post('/api/auth/forgot-password').send({ email: 5 })).status).toBe(400);
  });

  it('escapes the name in the HTML email', async () => {
    await signUp({ name: '<b>Bob</b>', email: 'bob@example.com' });
    await forgot('bob@example.com');
    expect(vi.mocked(sendEmail).mock.lastCall[0].html).toContain('Hi &lt;b&gt;Bob&lt;/b&gt;,');
  });
});

describe('using the link', () => {
  it('sets the new password, logs you in, ends every other session, and logs it', async () => {
    const ada = await signUp({ email: 'ada@example.com', password: 'old-password' });
    await forgot('ada@example.com');
    const res = await reset(tokenFromLastEmail(), 'new-password');
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: ada.user.id, email: 'ada@example.com' });
    expect(res.body.token).toBeTruthy();
    expect(refreshCookie(res)).toBeTruthy(); // logged in on this browser

    expect((await login('ada@example.com', 'old-password')).status).toBe(401);
    expect((await login('ada@example.com', 'new-password')).status).toBe(200);
    // The browser that was logged in before the reset is logged out.
    expect((await ada.agent.post('/api/auth/refresh')).status).toBe(401);

    const events = (await pool.query('SELECT action, actor_id FROM account_events WHERE user_id = $1', [ada.user.id])).rows;
    expect(events).toEqual([{ action: 'password_reset', actor_id: ada.user.id }]);
  });

  it('works only once', async () => {
    await signUp({ email: 'ada@example.com' });
    await forgot('ada@example.com');
    const token = tokenFromLastEmail();
    expect((await reset(token, 'new-password')).status).toBe(200);
    const again = await reset(token, 'another-password');
    expect(again.status).toBe(400);
    expect(again.body.error).toMatch(/expired or was already used/);
  });

  it('stops working after 30 minutes', async () => {
    await signUp({ email: 'ada@example.com' });
    await forgot('ada@example.com');
    await pool.query("UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL '1 second'");
    expect((await reset(tokenFromLastEmail(), 'new-password')).status).toBe(400);
  });

  it('only the newest link works', async () => {
    await signUp({ email: 'ada@example.com' });
    await forgot('ada@example.com');
    const first = tokenFromLastEmail();
    await forgot('ada@example.com');
    expect((await reset(first, 'new-password')).status).toBe(400);
    expect((await reset(tokenFromLastEmail(), 'new-password')).status).toBe(200);
  });

  it('refuses a made-up link or a missing one', async () => {
    expect((await reset('made-up', 'new-password')).status).toBe(400);
    expect((await request(app).post('/api/auth/reset-password').send({ new_password: 'new-password' })).status).toBe(400);
  });

  it('refuses a short password without using up the link', async () => {
    await signUp({ email: 'ada@example.com' });
    await forgot('ada@example.com');
    const token = tokenFromLastEmail();
    const short = await reset(token, 'short');
    expect(short.status).toBe(400);
    expect(short.body.error).toMatch(/at least 8/);
    expect((await reset(token, 'long-enough')).status).toBe(200);
  });

  it('does not change the password of an account disabled after the link was sent', async () => {
    const ada = await signUp({ email: 'ada@example.com', password: 'old-password' });
    await forgot('ada@example.com');
    await pool.query('UPDATE users SET disabled_at = NOW() WHERE id = $1', [ada.user.id]);
    expect((await reset(tokenFromLastEmail(), 'new-password')).status).toBe(403);
    const hash = (await pool.query('SELECT password_hash FROM users WHERE id = $1', [ada.user.id])).rows[0].password_hash;
    expect(await (await import('bcryptjs')).default.compare('old-password', hash)).toBe(true);
  });
});
