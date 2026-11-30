// Rate limiting: caps how many requests one IP address can make in a time window.
//
// Stops password guessing (brute force) and anyone hammering the API to slow it down.
// Counters live in memory, so they reset when the server restarts.

import { rateLimit } from 'express-rate-limit';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/**
 * Turns the limits off for the automated tests, which create dozens of accounts in seconds.
 *
 * Security: both variables must be set, so one stray setting can't switch the limits off in
 * production. test/rateLimit.test.js turns the limits back on to test them.
 */
const skip = () => process.env.NODE_ENV === 'test' && process.env.DISABLE_RATE_LIMIT === '1';

/**
 * Strict limit for routes that check a password: 10 failed attempts per 15 minutes.
 * Plenty for a person who mistyped, useless for a guessing script.
 */
export const loginLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  skipSuccessfulRequests: true, // only failed attempts count, so normal logins never get blocked
  standardHeaders: 'draft-8', // tells the client its limit through a RateLimit header
  legacyHeaders: false,
  skip,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

/**
 * Sign-up limit: 10 accounts per hour. Every request counts (successful ones too),
 * so a script can't mass-create accounts.
 */
export const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip,
  message: { error: 'Too many accounts created. Please try again in an hour.' },
});

/**
 * "Forgot password?" form: 5 requests per 15 minutes from one address. Every request counts.
 * Stops a script trying thousands of emails, or using up the free plan's 300 emails a day.
 */
export const forgotPasswordLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip,
  message: { error: 'Too many reset requests. Please wait 15 minutes and try again.' },
});

/**
 * Reset emails: at most 3 per email address per hour, whoever asks. Past that the request still
 * gets the usual answer, marked `req.resetEmailCapped`, and no email is sent.
 * Why not refuse: an error here would tell a stranger that this email had just been asked for.
 * Must run after express.json(), since it reads the email from the body.
 */
export const resetEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 3,
  keyGenerator: (req) => `email-${String(req.body?.email ?? '').trim().toLowerCase()}`,
  standardHeaders: false,
  legacyHeaders: false,
  skip,
  handler: (req, res, next) => {
    req.resetEmailCapped = true;
    next();
  },
});

/**
 * Get help's AI article check: 40 per person per hour. Past that, the request still goes on,
 * marked `req.aiArticleCheckOff`, and articles are matched by words alone (no AI call).
 * Why not refuse: the check only improves the matching, so running out shouldn't block anyone;
 * the cap just keeps one person (or a script) from running up the AI bill.
 * Keyed by the logged-in user, so it must run after requireAuth.
 */
export const articleCheckLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 40,
  keyGenerator: (req) => `user-${req.user.id}`,
  standardHeaders: false,
  legacyHeaders: false,
  skip,
  handler: (req, res, next) => {
    req.aiArticleCheckOff = true;
    next();
  },
});

/** General limit for every other API request: high enough that normal use never hits it. */
export const apiLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 500,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});
