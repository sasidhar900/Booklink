import nodemailer from 'nodemailer';

export async function deliverLink(to, purpose, link, minutes) {
  const { RESEND_API_KEY, SMTP_URL, NODE_ENV, MAIL_FROM } = process.env;
  const mail = {
    from: MAIL_FROM, to,
    subject: purpose === 'verify' ? 'Verify your BookLink email' : 'Reset your BookLink password',
    text: 'Open this link within ' + minutes + ' minutes.\n' + link
  };
  if (RESEND_API_KEY) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(mail),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      if (response.status === 403 && /only send testing emails|only send to your own email/i.test(detail?.message || '')) {
        throw Object.assign(new Error('Email delivery failed'), { restricted: true });
      }
      throw new Error('Email delivery failed');
    }
    return;
  }
  if (SMTP_URL) return nodemailer.createTransport(SMTP_URL).sendMail(mail);
  if (NODE_ENV === 'production') throw new Error('Missing email provider');
  console.log('Local mail:', link);
}
