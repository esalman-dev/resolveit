// Tests for rate limiting.
//
// The other test files switch the limits off; this one switches them back on. Vitest gives
// each test file fresh copies of the app's modules, so the counters start at zero.

import { describe, it, expect, beforeAll, vi } from 'vitest';
import { app, request, signUp } from './helpers.js';
import { sendEmail } from '../services/email.js';

vi.mock('../services/email.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendEmail: vi.fn(async () => {}),
}));

beforeAll(() => {
  process.env.DISABLE_RATE_LIMIT = '0';
});

describe('forgot password limits', () => {
  it('emails one address at most 3 times an hour, then blocks the visitor after 5 requests', async () => {
    await signUp({ email: 'bo@example.com' });
    const forgot = () => request(app).post('/api/auth/forgot-password').send({ email: 'bo@example.com' });

    // Requests 4 and 5 get the usual answer, so nobody learns the cap was hit, but no email.
    for (let i = 0; i < 5; i++) expect((await forgot()).status).toBe(202);
    expect(sendEmail).toHaveBeenCalledTimes(3);

    const blocked = await forgot();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many reset requests/i);
  });
});

const login = (password) =>
  request(app).post('/api/auth/login').send({ email: 'ada@example.com', password });

describe('login rate limit', () => {
  it('allows 10 failed logins, then blocks with 429', async () => {
    await signUp({ email: 'ada@example.com', password: 'password123' });

    for (let i = 0; i < 10; i++) {
      expect((await login('wrong-password')).status).toBe(401);
    }
    const blocked = await login('wrong-password');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many attempts/i);

    // Even the right password is blocked now; that's what stops a guessing script.
    expect((await login('password123')).status).toBe(429);
  });
});
