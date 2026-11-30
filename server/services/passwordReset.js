// "Forgot password?": making the emailed reset link, and choosing what the email says.
// The routes are in routes/auth.js (POST /api/auth/forgot-password and /reset-password).
//
// How a link works: a random token goes in the email, and only its SHA-256 hash is saved in
// password_reset_tokens. Whoever has the email can use the link, once, within 30 minutes.

import crypto from 'node:crypto';
import pool from '../db/index.js';
import { isDemoEmail } from './demo.js';
import { escapeHtml, sendEmail } from './email.js';

export const RESET_MINUTES = 30;

/** Hashes a reset token for storing and looking up (the same idea as refresh tokens). */
export const hashResetToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

/** The website's address, where the link in the email leads. */
const siteUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

/**
 * Handles a "Forgot password?" request for one email address, and sends the right email:
 *   a password account: a reset link
 *   a Google-only account: a reminder that it signs in with Google (there's no password)
 *   no account, a disabled account, or a demo account: nothing
 *
 * Security: the caller answers the same way in every case, so the form can't be used to find out
 * which emails have accounts. The email is sent without waiting for it, so the answer doesn't
 * wait on the email service (seconds slower would give away that an account exists).
 *
 * @returns {Promise<string>} what happened ('link', 'google', 'none'), for the tests
 */
export async function requestPasswordReset(email) {
  if (isDemoEmail(email)) return 'none'; // the demo addresses aren't real inboxes
  const user = (await pool.query(
    'SELECT id, name, email, password_hash, disabled_at FROM users WHERE email = $1',
    [email]
  )).rows[0];
  if (!user || user.disabled_at) return 'none';

  if (!user.password_hash) {
    deliver(googleReminderEmail(user));
    return 'google';
  }

  const raw = crypto.randomBytes(32).toString('base64url'); // 256 bits of randomness
  // Only the newest link works: asking again (or a typo in the first try) ends the older ones.
  // Housekeeping: old rows are deleted while we're here.
  await pool.query(
    "DELETE FROM password_reset_tokens WHERE (user_id = $1 AND used_at IS NULL) OR created_at < NOW() - INTERVAL '1 day'",
    [user.id]
  );
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
    [user.id, hashResetToken(raw), RESET_MINUTES]
  );
  // Why after "#": the part of an address after # stays in the browser. It's never sent to a
  // server, so the token can't end up in Vercel's logs or the page-view counts.
  deliver(resetLinkEmail(user, `${siteUrl()}/reset-password#token=${raw}`));
  return 'link';
}

/** Sends in the background; a failure is logged, never shown to the person asking. */
function deliver(message) {
  sendEmail(message).catch((err) => console.error('Password reset email failed:', err.message));
}

/** The email with the reset link. */
function resetLinkEmail(user, link) {
  const name = user.name.split(' ')[0];
  return {
    to: { email: user.email, name: user.name },
    subject: 'Reset your ResolveIT password',
    text: `Hi ${name},\n\nSomeone (hopefully you) asked to reset your ResolveIT password. Open this link to choose a new one:\n\n${link}\n\nThis link works once, for ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email; your password stays the same.`,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>Someone (hopefully you) asked to reset your ResolveIT password.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#4338ca;color:#ffffff;border-radius:6px;text-decoration:none;font-weight:600">Reset password</a></p>
<p>This link works once, for ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email; your password stays the same.</p>`,
  };
}

/** The email for an account that signs in with Google and has no password. */
function googleReminderEmail(user) {
  const name = user.name.split(' ')[0];
  const login = `${siteUrl()}/login`;
  return {
    to: { email: user.email, name: user.name },
    subject: 'Your ResolveIT login',
    text: `Hi ${name},\n\nSomeone asked to reset the password for this email. Your account uses Sign in with Google, so there's no password to reset. Log in with the Google button here:\n\n${login}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>Someone asked to reset the password for this email. Your account uses <strong>Sign in with Google</strong>, so there's no password to reset.</p>
<p><a href="${escapeHtml(login)}">Log in with the Google button</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>`,
  };
}
