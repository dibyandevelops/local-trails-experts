import { describe, expect, it } from 'vitest';
import { getAccountSwitchDecision } from '../account-switch-policy';

describe('account switch request policy', () => {
  it('allows read requests in both modes', () => {
    expect(getAccountSwitchDecision('GET', '/api/me', 'preview')).toBe('allow');
    expect(getAccountSwitchDecision('GET', '/api/me', 'action')).toBe('allow');
  });

  it('blocks all write methods during preview', () => {
    expect(getAccountSwitchDecision('POST', '/api/events/1/join', 'preview')).toBe('preview_read_only');
    expect(getAccountSwitchDecision('PATCH', '/api/me', 'preview')).toBe('preview_read_only');
    expect(getAccountSwitchDecision('DELETE', '/api/trails/1/save', 'preview')).toBe('preview_read_only');
  });

  it('allows normal writes in action mode but blocks sensitive operations', () => {
    expect(getAccountSwitchDecision('POST', '/api/events/1/join', 'action')).toBe('allow');
    expect(getAccountSwitchDecision('PATCH', '/api/me', 'action')).toBe('allow');
    expect(getAccountSwitchDecision('POST', '/api/payments/esewa/initiate', 'action')).toBe('sensitive_action');
    expect(getAccountSwitchDecision('DELETE', '/api/admin/users/1', 'action')).toBe('sensitive_action');
  });

  it('always allows explicit switch exit and logout', () => {
    expect(getAccountSwitchDecision('POST', '/api/admin/account-switch/stop', 'preview')).toBe('allow');
    expect(getAccountSwitchDecision('POST', '/api/logout', 'preview')).toBe('allow');
  });
});
