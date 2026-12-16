import { render } from "@react-email/render";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import type {
  IEmailProvider,
  PasswordResetEmailPayload,
  VerificationEmailPayload,
} from "@core/application/ports/auth.ports";
import { getServerEnv } from "@infra/config/env";
import { ResetPasswordTemplate } from "@infra/email/templates/reset-password";
import { VerifyEmailTemplate } from "@infra/email/templates/verify-email";

/**
 * Provedor de e-mail transacional via SMTP (Nodemailer + Mailpit no Docker WSL Ubuntu).
 * Desenvolvedor: Luis "BG"
 */
export class SmtpEmailProvider implements IEmailProvider {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(options: { host: string; port: number; from: string }) {
    this.from = options.from;
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: false,
    });
  }

  public async sendVerificationEmail(payload: VerificationEmailPayload): Promise<void> {
    const html = await render(VerifyEmailTemplate(payload));
    await this.transporter.sendMail({
      from: this.from,
      to: payload.to,
      subject: "Confirme seu e-mail — Chatuba Store",
      html,
    });
  }

  public async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    const html = await render(ResetPasswordTemplate(payload));
    await this.transporter.sendMail({
      from: this.from,
      to: payload.to,
      subject: "Recuperação de senha — Chatuba Store",
      html,
    });
  }
}

/**
 * Provedor de e-mail transacional via Resend (Produção).
 */
export class ResendEmailProvider implements IEmailProvider {
  private readonly client: Resend;
  private readonly from: string;

  constructor(options: { apiKey: string; from: string }) {
    this.client = new Resend(options.apiKey);
    this.from = options.from;
  }

  public async sendVerificationEmail(payload: VerificationEmailPayload): Promise<void> {
    const html = await render(VerifyEmailTemplate(payload));
    const { error } = await this.client.emails.send({
      from: this.from,
      to: payload.to,
      subject: "Confirme seu e-mail — Chatuba Store",
      html,
    });

    if (error) {
      throw new Error(`Falha ao enviar e-mail de verificação via Resend: ${error.message}`);
    }
  }

  public async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    const html = await render(ResetPasswordTemplate(payload));
    const { error } = await this.client.emails.send({
      from: this.from,
      to: payload.to,
      subject: "Recuperação de senha — Chatuba Store",
      html,
    });

    if (error) {
      throw new Error(`Falha ao enviar e-mail de recuperação via Resend: ${error.message}`);
    }
  }
}

export function createEmailProvider(): IEmailProvider {
  const env = getServerEnv();

  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY é obrigatória quando EMAIL_PROVIDER=resend.");
    }

    return new ResendEmailProvider({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM,
    });
  }

  return new SmtpEmailProvider({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    from: env.EMAIL_FROM,
  });
}
