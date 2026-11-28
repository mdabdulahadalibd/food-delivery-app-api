const nodemailer = require('nodemailer');

function createTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const port = Number(SMTP_PORT);

  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('Configure SMTP_HOST and a valid SMTP_PORT to send email');
    error.statusCode = 503;
    throw error;
  }

  if (Boolean(SMTP_USER) !== Boolean(SMTP_PASS)) {
    const error = new Error('Configure both SMTP_USER and SMTP_PASS, or leave both empty');
    error.statusCode = 503;
    throw error;
  }

  const options = {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true'
  };

  if (SMTP_USER) {
    options.auth = { user: SMTP_USER, pass: SMTP_PASS };
  }

  return nodemailer.createTransport(options);
}

async function sendOtpEmail({ to, subject, purpose, otp }) {
  const from = process.env.MAIL_FROM;

  if (!from) {
    const error = new Error('Configure MAIL_FROM to send email');
    error.statusCode = 503;
    throw error;
  }

  try {
    await createTransporter().sendMail({
      from,
      to,
      subject,
      text: `Your ${purpose} code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`
    });
  } catch (cause) {
    console.error('OTP email delivery failed:', cause.message);
    const error = new Error('Email delivery failed. Check your email provider limits/settings and retry later.');
    error.statusCode = 503;
    throw error;
  }
}

module.exports = { sendOtpEmail };
