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

// ---------------------------------------------------------------------------
// Gabarit commun des e-mails Scizz (tables + styles en ligne pour les clients mail)
// ---------------------------------------------------------------------------
const BRAND = {
  primary: '#6C63FF',
  primarySoft: '#ECEAFF',
  ink: '#1F1D2B',
  muted: '#7A7A85',
  border: '#E6E6EB',
  surface: '#F4F4F6',
};
const SUPPORT_EMAIL = 'contact@kobinatech.com';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const layout = ({ preheader, content }) => `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Scizz</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.surface};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.surface};">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 8px 24px;font-family:${FONT};font-size:26px;font-weight:800;letter-spacing:-0.5px;color:${BRAND.primary};">Scizz</td></tr>
      <tr><td style="background:#FFFFFF;border:1px solid ${BRAND.border};border-radius:16px;padding:40px 36px;font-family:${FONT};color:${BRAND.ink};">
        ${content}
      </td></tr>
      <tr><td style="padding:24px 8px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${BRAND.muted};">
        Vous recevez cet e-mail car vous disposez d'un compte Scizz.<br>
        Une question ? Écrivez-nous à <a href="mailto:${SUPPORT_EMAIL}" style="color:${BRAND.primary};text-decoration:none;">${SUPPORT_EMAIL}</a>.<br><br>
        © ${new Date().getFullYear()} Scizz · Kobinatech. Tous droits réservés.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

const heading = (text) =>
  `<h1 style="margin:0 0 20px;font-size:24px;line-height:32px;font-weight:700;color:${BRAND.ink};">${text}</h1>`;
const paragraph = (text) =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:26px;color:${BRAND.ink};">${text}</p>`;
const note = (text) =>
  `<p style="margin:24px 0 0;font-size:14px;line-height:22px;color:${BRAND.muted};">${text}</p>`;

const sendVerificationCode = (to, code) =>
  sendMail({
    to,
    subject: `${code} est votre code Scizz`,
    text: `Bonjour,\n\nVotre code de vérification Scizz est : ${code}\nIl est valable 10 minutes.\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\nL'équipe Scizz`,
    html: layout({
      preheader: `Votre code de vérification : ${code}`,
      content:
        heading('Votre code de vérification') +
        paragraph("Saisissez ce code dans l'application Scizz pour confirmer votre adresse e-mail.") +
        `<div style="margin:24px 0 8px;font-size:36px;font-weight:800;letter-spacing:10px;background:${BRAND.primarySoft};color:${BRAND.primary};border-radius:12px;padding:20px;text-align:center;">${code}</div>` +
        note("Ce code est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail."),
    }),
  });

/** E-mail envoyé au coiffeur lorsque son profil est validé par l'équipe Scizz. */
const sendHairdresserApproved = (to, fullName) => {
  const name = String(fullName || '').trim();
  const greeting = name ? `Bonjour ${escapeHtml(name)},` : 'Bonjour,';
  const steps = [
    ['Activez votre disponibilité', 'depuis l\'onglet Accueil de votre espace professionnel, pour apparaître auprès des clients.'],
    ['Répondez aux demandes', 'dans l\'onglet Demandes : acceptez ou refusez chaque réservation.'],
    ['Suivez vos rendez-vous', 'dans l\'onglet Agenda, du début à la fin de chaque prestation.'],
  ];
  const stepsHtml = steps
    .map(([title, body], i) => `
      <tr>
        <td valign="top" style="padding:0 14px 16px 0;width:28px;">
          <div style="width:28px;height:28px;border-radius:14px;background:${BRAND.primarySoft};color:${BRAND.primary};font-size:14px;font-weight:700;line-height:28px;text-align:center;">${i + 1}</div>
        </td>
        <td valign="top" style="padding:3px 0 16px;font-size:15px;line-height:23px;color:${BRAND.ink};">
          <strong>${title}</strong> ${body}
        </td>
      </tr>`)
    .join('');

  return sendMail({
    to,
    subject: 'Votre profil professionnel Scizz est validé',
    text: [
      name ? `Bonjour ${name},` : 'Bonjour,',
      '',
      "Nous avons le plaisir de vous informer que votre profil professionnel a été examiné et validé par l'équipe Scizz.",
      'Il est désormais visible par les clients de la plateforme.',
      '',
      'Pour bien démarrer :',
      ...steps.map(([title, body], i) => `${i + 1}. ${title} ${body}`),
      '',
      `Pour toute question, notre équipe reste à votre disposition à l'adresse ${SUPPORT_EMAIL}.`,
      '',
      'Nous vous souhaitons une belle réussite sur Scizz.',
      '',
      "Cordialement,",
      "L'équipe Scizz",
    ].join('\n'),
    html: layout({
      preheader: 'Votre profil est désormais visible par les clients Scizz.',
      content:
        `<div style="display:inline-block;margin:0 0 20px;padding:6px 12px;border-radius:999px;background:#E7F7EE;color:#1E9E5A;font-size:13px;font-weight:600;">Profil validé</div>` +
        heading('Bienvenue parmi les professionnels Scizz') +
        paragraph(greeting) +
        paragraph("Nous avons le plaisir de vous informer que votre profil professionnel a été examiné et <strong>validé</strong> par l'équipe Scizz. Il est désormais visible par les clients de la plateforme.") +
        `<p style="margin:28px 0 16px;font-size:16px;font-weight:700;color:${BRAND.ink};">Pour bien démarrer</p>` +
        `<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${stepsHtml}</table>` +
        `<div style="margin:12px 0 0;padding-top:24px;border-top:1px solid ${BRAND.border};">` +
        paragraph(`Pour toute question, notre équipe reste à votre disposition à l'adresse <a href="mailto:${SUPPORT_EMAIL}" style="color:${BRAND.primary};text-decoration:none;">${SUPPORT_EMAIL}</a>.`) +
        paragraph('Nous vous souhaitons une belle réussite sur Scizz.') +
        `<p style="margin:24px 0 0;font-size:16px;line-height:26px;color:${BRAND.ink};">Cordialement,<br><strong>L'équipe Scizz</strong></p>` +
        `</div>`,
    }),
  });
};

/** E-mail envoyé au coiffeur lorsque sa demande d'inscription est refusée. */
const sendHairdresserRejected = (to, fullName, reason) => {
  const name = String(fullName || '').trim();
  const motive = String(reason || '').trim();
  const greeting = name ? `Bonjour ${escapeHtml(name)},` : 'Bonjour,';

  return sendMail({
    to,
    subject: "Votre demande d'inscription professionnelle Scizz",
    text: [
      name ? `Bonjour ${name},` : 'Bonjour,',
      '',
      "Nous vous remercions de l'intérêt que vous portez à Scizz et du temps consacré à votre demande d'inscription en tant que professionnel.",
      "Après examen attentif de votre dossier, nous ne sommes malheureusement pas en mesure de valider votre profil à ce stade.",
      ...(motive ? ['', `Motif : ${motive}`] : []),
      '',
      `Si vous souhaitez obtenir davantage d'informations ou soumettre une nouvelle demande avec des éléments complémentaires, notre équipe reste à votre disposition à l'adresse ${SUPPORT_EMAIL}.`,
      '',
      "Nous vous remercions de votre compréhension.",
      '',
      'Cordialement,',
      "L'équipe Scizz",
    ].join('\n'),
    html: layout({
      preheader: "Suite à l'examen de votre demande d'inscription professionnelle.",
      content:
        heading("Votre demande d'inscription") +
        paragraph(greeting) +
        paragraph("Nous vous remercions de l'intérêt que vous portez à Scizz et du temps consacré à votre demande d'inscription en tant que professionnel.") +
        paragraph("Après examen attentif de votre dossier, nous ne sommes malheureusement pas en mesure de valider votre profil à ce stade.") +
        (motive
          ? `<div style="margin:24px 0;padding:16px 20px;border-left:3px solid ${BRAND.primary};background:${BRAND.surface};border-radius:0 12px 12px 0;">
               <p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;color:${BRAND.muted};">Motif</p>
               <p style="margin:0;font-size:15px;line-height:23px;color:${BRAND.ink};">${escapeHtml(motive).replace(/\n/g, '<br>')}</p>
             </div>`
          : '') +
        paragraph(`Si vous souhaitez obtenir davantage d'informations ou soumettre une nouvelle demande avec des éléments complémentaires, notre équipe reste à votre disposition à l'adresse <a href="mailto:${SUPPORT_EMAIL}" style="color:${BRAND.primary};text-decoration:none;">${SUPPORT_EMAIL}</a>.`) +
        paragraph('Nous vous remercions de votre compréhension.') +
        `<p style="margin:24px 0 0;font-size:16px;line-height:26px;color:${BRAND.ink};">Cordialement,<br><strong>L'équipe Scizz</strong></p>`,
    }),
  });
};

/** Code de réinitialisation du mot de passe. */
const sendPasswordResetCode = (to, code, fullName) => {
  const name = String(fullName || '').trim();
  return sendMail({
    to,
    subject: `${code} est votre code de réinitialisation Scizz`,
    text: [
      name ? `Bonjour ${name},` : 'Bonjour,',
      '',
      'Vous avez demandé à réinitialiser le mot de passe de votre compte Scizz.',
      `Votre code : ${code}`,
      'Il est valable 15 minutes.',
      '',
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste inchangé.",
      '',
      "L'équipe Scizz",
    ].join('\n'),
    html: layout({
      preheader: `Votre code de réinitialisation : ${code}`,
      content:
        heading('Réinitialisation de votre mot de passe') +
        paragraph(name ? `Bonjour ${escapeHtml(name)},` : 'Bonjour,') +
        paragraph('Vous avez demandé à réinitialiser le mot de passe de votre compte Scizz. Saisissez ce code dans l’application pour choisir un nouveau mot de passe.') +
        `<div style="margin:24px 0 8px;font-size:36px;font-weight:800;letter-spacing:10px;background:${BRAND.primarySoft};color:${BRAND.primary};border-radius:12px;padding:20px;text-align:center;">${code}</div>` +
        note("Ce code est valable 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste inchangé."),
    }),
  });
};

module.exports = {
  isConfigured,
  sendMail,
  sendVerificationCode,
  sendHairdresserApproved,
  sendHairdresserRejected,
  sendPasswordResetCode,
};
