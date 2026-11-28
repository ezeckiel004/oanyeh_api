export interface SendOtpEmailInput {
  toEmail: string;
  code: string;
  expiresInMinutes: number;
}

export interface IOtpEmailSenderPort {
  sendOtpEmail(input: SendOtpEmailInput): Promise<void>;
}
