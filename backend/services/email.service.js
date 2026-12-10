// services/email.service.js
// Envoi d'e-mails : API HTTP Resend si RESEND_API_KEY est défini (fonctionne sur Render,
// qui bloque les ports SMTP), sinon SMTP classique.
// Variables : RESEND_API_KEY, MAIL_FROM  |  ou SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
const https = require('https');
const nodemailer = require('nodemailer');

let transporter = null;

const useResend = () => !!process.env.RESEND_API_KEY;

const isConfigured = () =>
  useResend() || !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const sendWithResend = (message) =>
  new Promise((resolve, reject) => {
    const body = JSON.stringify(message);
    const req = https.request(
      {
        hostname: 'api.resend.com',
        path: '/emails',
        method: 'POST',
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) return resolve(data);
          reject(new Error(`Resend ${res.statusCode}: ${data}`));
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Resend timeout')));
    req.on('error', reject);
    req.end(body);
  });

const getTransporter = () => {
  if (!transporter) {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      // Ne jamais bloquer la requête si le serveur SMTP est injoignable
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
};

const sendMail = async ({ to, subject, text, html }) => {
  if (!isConfigured()) {
    throw Object.assign(new Error('SMTP non configuré'), { code: 'EMAIL_NOT_CONFIGURED' });
  }
  const from = process.env.MAIL_FROM || `Scizz <${process.env.SMTP_USER || 'contact@kobinatech.com'}>`;
  if (useResend()) {
    await sendWithResend({ from, to: [to], subject, text, html });
    return;
  }
  await getTransporter().sendMail({ from, to, subject, text, html });
};

const sendVerificationCode = (to, code) =>
  sendMail({
    to,
    subject: `${code} est votre code Scizz`,
    text: `Bonjour,\n\nVotre code de vérification Scizz est : ${code}\nIl est valable 10 minutes.\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\nL'équipe Scizz`,
    html: `
      <div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1F1D2B">
        <h1 style="font-size:24px;margin:0 0 16px">Votre code de vérification</h1>
        <p style="font-size:16px;line-height:24px;color:#7A7A85;margin:0 0 24px">Saisissez ce code dans l'application Scizz pour confirmer votre adresse e-mail.</p>
        <div style="font-size:36px;font-weight:800;letter-spacing:10px;background:#ECEAFF;color:#6C63FF;border-radius:16px;padding:20px;text-align:center">${code}</div>
        <p style="font-size:14px;line-height:20px;color:#7A7A85;margin:24px 0 0">Ce code est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>
      </div>`,
  });

module.exports = { isConfigured, sendMail, sendVerificationCode };
