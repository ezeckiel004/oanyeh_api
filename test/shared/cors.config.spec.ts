import { createCorsOptions, isCorsOriginAllowed } from '../../src/shared/config/cors.config';

describe('cors.config', () => {
  describe('isCorsOriginAllowed', () => {
    it('allows requests with no Origin header (mobile clients / curl)', () => {
      expect(isCorsOriginAllowed(undefined, 'https://app.oanyeh.com')).toBe(true);
    });

    it('allows Flutter Web loopback origins on dynamic ports', () => {
      expect(isCorsOriginAllowed('http://localhost:54321', 'http://localhost:3000')).toBe(true);
      expect(isCorsOriginAllowed('http://127.0.0.1:61234', 'http://localhost:3000')).toBe(true);
      expect(isCorsOriginAllowed('http://[::1]:8080', 'http://localhost:3000')).toBe(true);
    });

    it('allows explicitly configured origins', () => {
      expect(
        isCorsOriginAllowed('https://app.oanyeh.com', 'http://localhost:3000, https://app.oanyeh.com'),
      ).toBe(true);
    });

    it('allows external origins when wildcard is configured', () => {
      expect(isCorsOriginAllowed('https://preview.oanyeh.com', '*')).toBe(true);
    });

    it('rejects unconfigured external origins', () => {
      expect(isCorsOriginAllowed('https://evil.example.com', 'https://app.oanyeh.com')).toBe(false);
    });
  });

  describe('createCorsOptions', () => {
    it('wires origin callback, allowedHeaders, exposedHeaders and 204 preflight status', () => {
      const options = createCorsOptions('https://app.oanyeh.com');

      expect(options.credentials).toBe(true);
      expect(options.optionsSuccessStatus).toBe(204);
      expect(options.allowedHeaders).toEqual(
        expect.arrayContaining(['Content-Type', 'Authorization', 'X-Request-Id']),
      );
      expect(options.exposedHeaders).toEqual(expect.arrayContaining(['X-Request-Id']));

      const originFn = options.origin as (
        origin: string | undefined,
        callback: (err: Error | null, allow?: boolean) => void,
      ) => void;

      const allowCallback = jest.fn();
      originFn('http://localhost:51234', allowCallback);
      expect(allowCallback).toHaveBeenCalledWith(null, true);

      const denyCallback = jest.fn();
      originFn('https://evil.example.com', denyCallback);
      expect(denyCallback).toHaveBeenCalledWith(null, false);
    });
  });
});
