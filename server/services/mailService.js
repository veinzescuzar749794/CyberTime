import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

const transporter = config.smtpConfigured ? nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: { user: config.smtp.user, pass: config.smtp.pass },
  connectionTimeout: 5_000,
  greetingTimeout: 5_000,
  socketTimeout: 10_000,
}) : null;

export function createPasswordResetMailer(mailTransport = transporter, logger = console) {
  return async function sendPasswordResetEmail(email, resetUrl) {
    if (!mailTransport) throw new Error('SMTP is not configured');
    try {
      await mailTransport.sendMail({
        from: config.smtp.from,
        to: email,
        subject: 'Reset your CyberTime password',
        text: `We received a request to reset your CyberTime password. This link expires in 30 minutes and can only be used once:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<p>We received a request to reset your CyberTime password.</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 30 minutes and can only be used once. If you did not request this, you can ignore this email.</p>`,
      });
    } catch (error) {
      logger.error('Password recovery email delivery failed:', {
        code: error.code,
        message: error.message,
      });
      throw new Error('Password recovery email delivery failed.');
    }
  };
}

export const sendPasswordResetEmail = createPasswordResetMailer();
