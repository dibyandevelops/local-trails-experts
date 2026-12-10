import type { AccountSwitchMode } from '@/lib/auth';

export type AccountSwitchDecision = 'allow' | 'preview_read_only' | 'sensitive_action';

const ACCOUNT_SWITCH_STOP_PATH = '/api/admin/account-switch/stop';
const ACCOUNT_SWITCH_LOGOUT_PATH = '/api/logout';

export function isAccountSwitchControlPath(pathname: string) {
  return pathname === ACCOUNT_SWITCH_STOP_PATH || pathname === ACCOUNT_SWITCH_LOGOUT_PATH;
}

const SENSITIVE_ACTION_PATHS = [
  /^\/api\/admin(?:\/|$)/,
  /^\/api\/(?:auth(?:\/|$)|login$|register$)/,
  /^\/api\/me\/delete-request(?:\/|$)/,
  /^\/api\/payments(?:\/|$)/,
  /^\/api\/bookings\/[^/]+\/(?:payment-proof|receipt)(?:\/|$)/,
  /^\/api\/events\/[^/]+\/bookings\/request-payment(?:\/|$)/,
  /^\/api\/organizations\/[^/]+\/subscription-payments(?:\/|$)/,
  /^\/api\/organization-subscription-settings(?:\/|$)/,
  /^\/api\/strava(?:\/|$)/,
  /^\/api\/experts\/[^/]+\/strava(?:\/|$)/,
  /^\/api\/experts\/apply(?:\/|$)/,
];

export function isUnsafeHttpMethod(method: string) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
}

export function getAccountSwitchDecision(
  method: string,
  pathname: string,
  mode: AccountSwitchMode
): AccountSwitchDecision {
  if (!isUnsafeHttpMethod(method) || isAccountSwitchControlPath(pathname)) {
    return 'allow';
  }

  if (mode === 'preview') return 'preview_read_only';
  if (SENSITIVE_ACTION_PATHS.some((pattern) => pattern.test(pathname))) {
    return 'sensitive_action';
  }

  return 'allow';
}
