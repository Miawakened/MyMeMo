
const { Resend } = require("resend");
const config = require("./config");

async function sendEmail({ to, subject, text, html }) {
  if (
    config.emailProvider !== "resend" ||
    !config.emailApiKey ||
    !config.emailFrom
  ) {
    throw new Error("Email delivery is not configured.");
  }

  const resend = new Resend(config.emailApiKey);
  const { error } = await resend.emails.send({
    from: config.emailFrom,
    to,
    subject,
    text,
    html,
    replyTo: config.supportEmail || undefined,
  });

  if (error) {
    console.error("Resend could not send an email.");
    throw new Error("The email provider could not send the message.");
  }
}

function sendVerificationEmail(to, link) {
  return sendEmail({
    to,
    subject: "Verify your MyMeMo email",
    text: `Verify your email by opening this link: ${link}`,
    html: `<p>Verify your email by clicking this link:</p><p><a href="${link}">Verify email</a></p>`,
  });
}

function sendEmailChangeVerification(to, link) {
  return sendEmail({
    to,
    subject: "Confirm your new MyMeMo email",
    text: `Confirm your new email address by opening this link: ${link}`,
    html: `<p>Confirm your new email address by clicking this link:</p><p><a href="${link}">Confirm email change</a></p>`,
  });
}

function sendPasswordResetEmail(to, link) {
  return sendEmail({
    to,
    subject: "Reset your MyMeMo password",
    text: `Reset your password by opening this link: ${link}`,
    html: `<p>Reset your password by clicking this link:</p><p><a href="${link}">Reset password</a></p>`,
  });
}

function sendPasswordChangedEmail(to) {
  return sendEmail({
    to,
    subject: "Your MyMeMo password was changed",
    text: `Your MyMeMo password was changed. If you did not make this change, contact us at ${config.supportEmail}.`,
    html: `<p>Your MyMeMo password was changed. If you did not make this change, <a href="mailto:${config.supportEmail}">contact support</a>.</p>`,
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
  sendEmailChangeVerification
};