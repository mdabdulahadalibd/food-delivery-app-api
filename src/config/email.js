const nodemailer = require('nodemailer');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOtpEmailContent(purpose, otp) {
  const isPasswordReset = purpose === 'password reset';
  const heading = isPasswordReset ? 'Reset your password' : 'Verify your email';
  const safePurpose = escapeHtml(purpose);
  const safeOtp = escapeHtml(otp);

  return {
    text: `Your ${purpose} code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
    html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f5f4;font-family:Arial,Helvetica,sans-serif;color:#202b27;">
    <div style="display:none;font-size:1px;color:#f3f5f4;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
      Your one-time code is inside. It expires in 10 minutes.
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f5f4;padding:36px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;">
            <tr>
              <td style="padding:0 0 18px;text-align:center;">
                <span style="display:inline-block;width:34px;height:34px;line-height:34px;border-radius:11px;background:#16835d;color:#ffffff;font-size:18px;font-weight:bold;vertical-align:middle;">F</span>
                <span style="padding-left:8px;color:#24342d;font-size:14px;font-weight:bold;letter-spacing:1.6px;vertical-align:middle;">FOOD DELIVERY</span>
              </td>
            </tr>
            <tr>
              <td style="padding:0;background:#ffffff;border:1px solid #e8eeea;border-radius:18px;overflow:hidden;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="height:6px;background:#16835d;font-size:0;line-height:0;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding:38px 38px 12px;text-align:center;">
                      <div style="display:inline-block;padding:8px 12px;border-radius:30px;background:#eaf6ef;color:#16835d;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">SECURITY CODE</div>
                      <h1 style="margin:18px 0 10px;color:#202b27;font-size:26px;line-height:1.25;">${heading}</h1>
                      <p style="margin:0;color:#68756f;font-size:15px;line-height:1.7;">Use this one-time code to complete your ${safePurpose}.</p>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:22px 38px 14px;">
                      <div style="display:inline-block;min-width:220px;padding:17px 24px;border:1px dashed #b6d9c6;border-radius:12px;background:#f6fbf8;color:#146b4d;font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;">${safeOtp}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:12px 38px 34px;text-align:center;">
                      <p style="margin:0;color:#68756f;font-size:13px;line-height:1.7;">This code expires in <strong style="color:#34443c;">10 minutes</strong>.</p>
                      <p style="margin:15px 0 0;color:#8a9590;font-size:12px;line-height:1.7;">If you didn't request this code, you can safely ignore this email. Never share your code with anyone.</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 10px 0;text-align:center;color:#98a29d;font-size:11px;line-height:1.7;">
                This is an automated message. Please do not reply to this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
  };
}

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
    const content = getOtpEmailContent(purpose, otp);
    await createTransporter().sendMail({
      from,
      to,
      subject,
      ...content
    });
  } catch (cause) {
    console.error('OTP email delivery failed:', cause.message);
    const error = new Error('Email delivery failed. Check your email provider limits/settings and retry later.');
    error.statusCode = 503;
    throw error;
  }
}

module.exports = { sendOtpEmail, getOtpEmailContent };
