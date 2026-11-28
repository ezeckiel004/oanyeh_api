import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';

describe('PiiRedactingLogger (R7)', () => {
  it('masks sensitive object keys recursively', () => {
    const lines: string[] = [];
    const logger = new PiiRedactingLogger((line) => lines.push(line), 'production');

    logger.log('User login attempt', {
      userId: 'user-123',
      email: 'sarah@exemple.fr',
      phoneE164: '+33612345678',
      password: 'SuperSecretPassword!',
      passwordHash: '$2b$12$hash',
      birthDate: '1997-05-14',
      nested: {
        accessToken: 'jwt-access-123',
        refreshToken: 'jwt-refresh-456',
        authorization: 'Bearer secret.jwt.token',
        textResponse: 'Réponse personnelle sensible',
        body: 'Message privé de chat',
        content: 'Contenu confidentiel',
        safeField: 'visible-value',
      },
      items: [{ email: 'other@exemple.fr', status: 'ACTIVE' }],
    });

    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]) as {
      level: string;
      message: string;
      meta: Record<string, unknown>;
    };

    expect(parsed.level).toBe('info');
    expect(parsed.meta.userId).toBe('user-123');
    expect(parsed.meta.email).toBe('[REDACTED]');
    expect(parsed.meta.phoneE164).toBe('[REDACTED]');
    expect(parsed.meta.password).toBe('[REDACTED]');
    expect(parsed.meta.passwordHash).toBe('[REDACTED]');
    expect(parsed.meta.birthDate).toBe('[REDACTED]');

    const nested = parsed.meta.nested as Record<string, unknown>;
    expect(nested.accessToken).toBe('[REDACTED]');
    expect(nested.refreshToken).toBe('[REDACTED]');
    expect(nested.authorization).toBe('[REDACTED]');
    expect(nested.textResponse).toBe('[REDACTED]');
    expect(nested.body).toBe('[REDACTED]');
    expect(nested.content).toBe('[REDACTED]');
    expect(nested.safeField).toBe('visible-value');

    const items = parsed.meta.items as Array<Record<string, unknown>>;
    expect(items[0].email).toBe('[REDACTED]');
    expect(items[0].status).toBe('ACTIVE');
  });

  it('masks emails, phone numbers, bearer tokens, and key=value secrets inside string messages', () => {
    const lines: string[] = [];
    const logger = new PiiRedactingLogger((line) => lines.push(line), 'development');

    logger.warn(
      'Auth failed for sarah.dupont@exemple.fr phone +33612345678 with Bearer abc.def.ghi and token=xyz123',
      'AuthContext',
    );

    expect(lines).toHaveLength(1);
    const raw = lines[0];
    expect(raw).not.toContain('sarah.dupont@exemple.fr');
    expect(raw).not.toContain('+33612345678');
    expect(raw).not.toContain('abc.def.ghi');
    expect(raw).not.toContain('xyz123');
    expect(raw).toContain('[REDACTED]');
    expect(raw).toContain('AuthContext');
  });

  it('handles circular references and Error instances safely without leaking PII', () => {
    const lines: Array<{ line: string; isError: boolean }> = [];
    const logger = new PiiRedactingLogger((line, isError) => lines.push({ line, isError }));

    const circular: Record<string, unknown> = { email: 'secret@exemple.fr', safe: 42 };
    circular.self = circular;

    logger.error(new Error('Failure for alice@exemple.fr'), circular, 'Filter');

    expect(lines).toHaveLength(1);
    expect(lines[0].isError).toBe(true);
    expect(lines[0].line).not.toContain('secret@exemple.fr');
    expect(lines[0].line).not.toContain('alice@exemple.fr');
    expect(lines[0].line).toContain('[Circular]');
  });
});
