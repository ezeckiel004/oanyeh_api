import * as net from 'net';
import * as tls from 'tls';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../../shared/config/env.schema';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { IOtpEmailSenderPort, SendOtpEmailInput } from '../../domain/ports/otp-email-sender.port';

const SMTP_TIMEOUT_MS = 10_000;

export class SmtpOtpEmailSenderAdapter implements IOtpEmailSenderPort {
  private readonly host: string;
  private readonly port: number;
  private readonly secure: boolean;
  private readonly user: string;
  private readonly pass: string;
  private readonly from: string;

  constructor(
    configService: ConfigService<EnvConfig, true>,
    private readonly logger: PiiRedactingLogger,
  ) {
    this.host = configService.get('SMTP_HOST', { infer: true });
    this.port = configService.get('SMTP_PORT', { infer: true });
    this.secure = configService.get('SMTP_SECURE', { infer: true });
    this.user = configService.get('SMTP_USER', { infer: true });
    this.pass = configService.get('SMTP_PASS', { infer: true });
    this.from = configService.get('SMTP_FROM', { infer: true });
  }

  async sendOtpEmail(input: SendOtpEmailInput): Promise<void> {
    const safeTo = this.sanitizeHeaderValue(input.toEmail);
    const safeFrom = this.sanitizeHeaderValue(this.from);
    const subject = 'Votre code de vérification OANYEH';
    const textBody = [
      'Bonjour,',
      '',
      `Voici votre code de vérification OANYEH : ${input.code}`,
      `Ce code expire dans ${input.expiresInMinutes} minutes.`,
      '',
      "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
    ].join('\r\n');

    const normalizedHost = this.host.trim().toLowerCase();
    const isBrevoApiKey = this.pass.trim().startsWith('xkeysib-');
    const isResendApiKey = this.pass.trim().startsWith('re_');
    const transport =
      normalizedHost === 'api.resend.com' || isResendApiKey
        ? 'resend_https'
        : normalizedHost === 'api.brevo.com' || isBrevoApiKey
          ? 'brevo_https'
          : 'smtp';

    try {
      if (transport === 'resend_https') {
        await this.sendViaResendApi(safeFrom, safeTo, subject, textBody);
      } else if (transport === 'brevo_https') {
        await this.sendViaBrevoApi(safeFrom, safeTo, subject, textBody);
      } else {
        const mimeMessage = [
          `From: OANYEH <${safeFrom}>`,
          `To: <${safeTo}>`,
          `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset=UTF-8',
          'Content-Transfer-Encoding: 8bit',
          '',
          textBody,
        ].join('\r\n');

        await this.sendViaSmtp(safeFrom, safeTo, mimeMessage);
      }
    } catch (error) {
      // R7: Log technical transport failure without PII or OTP code.
      this.logger.error(
        {
          event: 'auth.otp_email_failed',
          transport,
          host: normalizedHost,
          port: this.port,
          secure: this.secure,
          errorName: error instanceof Error ? error.name : 'UnknownError',
          errorMessage: this.describeError(error),
        },
        SmtpOtpEmailSenderAdapter.name,
      );
      throw error;
    }

    // R7: Never log plaintext OTP code or recipient email.
    this.logger.log({ event: 'auth.otp_email_dispatched', transport }, SmtpOtpEmailSenderAdapter.name);
  }

  private describeError(error: unknown): string {
    if (!(error instanceof Error)) {
      return String(error);
    }
    const code = (error as Error & { code?: unknown }).code;
    const base = `${typeof code === 'string' ? `[${code}] ` : ''}${error.message}`.trim();
    if (error instanceof AggregateError && Array.isArray(error.errors) && error.errors.length > 0) {
      const nested = error.errors.map((inner) => this.describeError(inner)).join(' | ');
      return `${base ? `${base} ` : ''}(${nested})`;
    }
    return base || error.name;
  }

  private async sendViaBrevoApi(
    from: string,
    to: string,
    subject: string,
    textContent: string,
  ): Promise<void> {
    if (!this.pass) {
      throw new Error('BREVO_API_KEY (SMTP_PASS) is required when SMTP_HOST=api.brevo.com');
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': this.pass,
      },
      body: JSON.stringify({
        sender: { name: 'OANYEH', email: from },
        to: [{ email: to }],
        subject,
        textContent,
      }),
      signal: AbortSignal.timeout(SMTP_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorBody = (await response.text().catch(() => '')).slice(0, 200);
      throw new Error(`Brevo API error: HTTP ${response.status}${errorBody ? ` - ${errorBody}` : ''}`);
    }
  }

  private async sendViaResendApi(
    from: string,
    to: string,
    subject: string,
    textContent: string,
  ): Promise<void> {
    const apiKey = this.pass.trim();
    if (!apiKey) {
      throw new Error('RESEND_API_KEY (SMTP_PASS) is required when using Resend');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: `OANYEH <${from}>`,
        to: [to],
        subject,
        text: textContent,
      }),
      signal: AbortSignal.timeout(SMTP_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorBody = (await response.text().catch(() => '')).slice(0, 200);
      throw new Error(`Resend API error: HTTP ${response.status}${errorBody ? ` - ${errorBody}` : ''}`);
    }
  }

  private sanitizeHeaderValue(value: string): string {
    return value.replace(/[\r\n]/g, '').trim();
  }

  private async sendViaSmtp(from: string, to: string, dataPayload: string): Promise<void> {
    const socket = await this.openSocket();

    try {
      await this.expectCode(socket, 220);
      await this.sendCommand(socket, 'EHLO oanyeh.local', 250);

      if (this.user && this.pass) {
        await this.sendCommand(socket, 'AUTH LOGIN', 334);
        await this.sendCommand(socket, Buffer.from(this.user, 'utf8').toString('base64'), 334);
        await this.sendCommand(socket, Buffer.from(this.pass, 'utf8').toString('base64'), 235);
      }

      await this.sendCommand(socket, `MAIL FROM:<${from}>`, 250);
      await this.sendCommand(socket, `RCPT TO:<${to}>`, 250);
      await this.sendCommand(socket, 'DATA', 354);

      const dotStuffed = dataPayload
        .split('\r\n')
        .map((line) => (line.startsWith('.') ? `.${line}` : line))
        .join('\r\n');

      await this.sendCommand(socket, `${dotStuffed}\r\n.`, 250);
      await this.sendCommand(socket, 'QUIT', 221);
    } finally {
      socket.destroy();
    }
  }

  private openSocket(): Promise<net.Socket> {
    return new Promise((resolve, reject) => {
      const socket = this.secure
        ? tls.connect({ host: this.host, port: this.port })
        : net.createConnection({ host: this.host, port: this.port });

      socket.setTimeout(SMTP_TIMEOUT_MS);

      const onError = (err: Error) => {
        socket.destroy();
        reject(err);
      };

      const onTimeout = () => {
        socket.destroy();
        reject(new Error('SMTP connection timeout'));
      };

      socket.once('error', onError);
      socket.once('timeout', onTimeout);
      socket.once(this.secure ? 'secureConnect' : 'connect', () => {
        socket.off('error', onError);
        resolve(socket);
      });
    });
  }

  private async sendCommand(
    socket: net.Socket,
    command: string,
    expectedCode: number,
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      socket.write(`${command}\r\n`, 'utf8', (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
    await this.expectCode(socket, expectedCode);
  }

  private expectCode(socket: net.Socket, expectedCode: number): Promise<void> {
    return new Promise((resolve, reject) => {
      let buffer = '';

      const cleanup = () => {
        socket.off('data', onData);
        socket.off('error', onError);
        socket.off('close', onClose);
      };

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      const onClose = () => {
        cleanup();
        reject(new Error('SMTP connection closed unexpectedly'));
      };

      const onData = (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\r\n');
        for (let i = 0; i < lines.length - 1; i += 1) {
          const line = lines[i];
          if (/^\d{3} /.test(line)) {
            const code = Number(line.slice(0, 3));
            cleanup();
            if (code !== expectedCode) {
              reject(new Error(`Unexpected SMTP status code ${code}, expected ${expectedCode}`));
              return;
            }
            resolve();
            return;
          }
        }
      };

      socket.on('data', onData);
      socket.once('error', onError);
      socket.once('close', onClose);
    });
  }
}
