export interface IPasswordVerifierPort {
  verify(plainPassword: string, passwordHash: string): Promise<boolean>;
}
