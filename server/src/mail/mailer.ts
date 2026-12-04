import nodemailer from "nodemailer";
import { config } from "../config";
import { logger } from "../logger";

export interface Mail { to: string; subject: string; text: string; }
export interface Mailer { send(mail: Mail): Promise<void>; }

/** Development/test transport: keeps mail in memory so flows can be exercised without an SMTP account. */
export class DevMailer implements Mailer {
  outbox: Mail[] = [];
  async send(mail: Mail) { this.outbox.push(mail); logger.info({ to: mail.to, subject: mail.subject }, "dev mail captured (not sent)"); }
  last(to?: string) { return [...this.outbox].reverse().find((m) => !to || m.to === to); }
}

export class SmtpMailer implements Mailer {
  private t = nodemailer.createTransport({
    host: config.email.smtpHost, port: config.email.smtpPort, secure: config.email.smtpPort === 465,
    auth: config.email.smtpUser ? { user: config.email.smtpUser, pass: config.email.smtpPass } : undefined,
  });
  async send(mail: Mail) { await this.t.sendMail({ from: config.email.from, ...mail }); }
}

export const createMailer = (): Mailer => (config.email.transport === "smtp" ? new SmtpMailer() : new DevMailer());

const link = (path: string, token: string) => `${config.webOrigin[0]}${path}?token=${encodeURIComponent(token)}`;
const sign = "\n\n— FitTrack\nIf you did not expect this email you can ignore it.";

export const templates = {
  verifyEmail: (name: string, token: string) => ({ subject: "Verify your FitTrack email", text: `Hi ${name},\n\nConfirm your email address to finish setting up FitTrack:\n${link("/verify-email", token)}\n\nThis link expires in 24 hours.${sign}` }),
  resetPassword: (name: string, token: string) => ({ subject: "Reset your FitTrack password", text: `Hi ${name},\n\nUse this link to choose a new password:\n${link("/reset-password", token)}\n\nThis link expires in 1 hour and can be used once.${sign}` }),
  passwordChanged: (name: string) => ({ subject: "Your FitTrack password was changed", text: `Hi ${name},\n\nYour password was just changed and other devices were signed out. If this wasn't you, reset your password immediately from the login page.${sign}` }),
  changeEmail: (name: string, token: string) => ({ subject: "Confirm your new FitTrack email", text: `Hi ${name},\n\nConfirm this address to make it your FitTrack login:\n${link("/verify-email", token)}\n\nThis link expires in 24 hours.${sign}` }),
  emailChanged: (name: string, newEmail: string) => ({ subject: "Your FitTrack email was changed", text: `Hi ${name},\n\nThe login email on your account is now ${newEmail}. If this wasn't you, contact support right away.${sign}` }),
  trainerInvite: (trainerName: string, token: string) => ({ subject: `${trainerName} invited you to train on FitTrack`, text: `${trainerName} invited you to be their client on FitTrack.\n\nAccept the invitation (log in or create a free account first):\n${link("/invite", token)}\n\nThe invitation expires in 14 days.${sign}` }),
};
