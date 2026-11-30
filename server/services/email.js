// Sending email (password reset links) through Brevo's email API.
//
//   BREVO_API_KEY  the key from Brevo (Settings > SMTP & API > API keys)
//   EMAIL_FROM     the sender address, verified in Brevo (Senders, domains & dedicated IPs)
//
// Without a key, nothing is sent: while developing, the email is printed in the server's terminal
// instead, so the reset link can still be clicked. On the live server only a warning is printed,
// because a reset link in the logs would let anyone who can read them use it.

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const FROM_NAME = 'ResolveIT';

/** True when the server can really send email. */
export const emailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);

/**
 * Makes text safe to put inside an HTML email: a name like "<b>Bob" shows as typed instead of
 * changing the email's layout.
 */
export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Sends one email.
 * @param to { email, name }
 * @param subject the subject line
 * @param text the plain-text version (for email apps that don't show HTML)
 * @param html the HTML version
 * @throws if Brevo refuses it (wrong key, unverified sender, daily limit reached)
 */
export async function sendEmail({ to, subject, text, html }) {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      console.warn(`Email is not set up (BREVO_API_KEY, EMAIL_FROM), so "${subject}" was not sent.`);
    } else {
      console.log(`\n--- Email not sent (no BREVO_API_KEY); it would say: ---\nTo: ${to.email}\nSubject: ${subject}\n\n${text}\n---\n`);
    }
    return;
  }

  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: process.env.EMAIL_FROM },
      to: [{ email: to.email, name: to.name }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Brevo refused the email (${res.status}): ${await res.text().catch(() => '')}`);
  }
}
