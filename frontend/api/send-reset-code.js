import { authorizeRelay, validEmail, validName } from '../server-lib/email-security.js';

export default async function handler(req, res) {
  if (!authorizeRelay(req, res)) return;
  const { to, code, minutes = 15, name } = req.body || {};
  if (!validEmail(to) || typeof code !== 'string' || !/^\d{6,12}$/.test(code)
      || !Number.isInteger(minutes) || minutes < 1 || minutes > 60 || !validName(name)) {
    return res.status(400).json({ ok: false, error: 'invalid request' });
  }
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return res.status(503).json({ ok: false, error: 'email service unavailable' });
  const headers = { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' };
  const query = new URLSearchParams({ code, email: to });
  const template = {
    id: 'tobuylists-password-reset',
    variables: { CODE: code, MINUTES: minutes, RESET_URL: `https://www.tobuylists.com/reset?${query}` },
  };
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ to: [to], template }),
    });
    if (!result.ok) return res.status(502).json({ ok: false, error: 'email delivery failed' });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json({ ok: false, error: 'email delivery failed' });
  }
}
