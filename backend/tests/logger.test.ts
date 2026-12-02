import { describe, expect, it } from 'vitest';
import { maskSensitive } from '../src/utils/logger.js';

describe('Logger secret masking', () => {
  it('masks GitHub classic and fine-grained PATs', () => {
    const raw = 'Auth failed with ghp_1234567890abcdef and github_pat_9876543210xyz';
    const masked = maskSensitive(raw);
    expect(masked).not.toContain('1234567890abcdef');
    expect(masked).not.toContain('9876543210xyz');
    expect(masked).toContain('ghp_***REDACTED***');
    expect(masked).toContain('github_pat_***REDACTED***');
  });

  it('masks Bearer authorization headers', () => {
    const masked = maskSensitive('Authorization: Bearer secret_jwt_token_value');
    expect(masked).toBe('Authorization: Bearer ***REDACTED***');
  });
});
