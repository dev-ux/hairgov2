// services/email.service.js
// Envoi d'e-mails via SMTP (Brevo, Gmail, etc.).
// Variables d'environnement : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
const nodemailer = require('nodemailer');

let transporter = null;

const isConfigured = () =>
  !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = () => {
  if (!transporter) {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
};

const sendMail = async ({ to, subject, text, html }) => {
  if (!isConfigured()) {
    throw Object.assign(new Error('SMTP non configuré'), { code: 'EMAIL_NOT_CONFIGURED' });
  }
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || `Scizz <${process.env.SMTP_USER}>`,
    to,
    subject,
    text,
    html,
  });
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
