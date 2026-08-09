import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_RETURN_PATH,
  ACCOUNT_SIGN_IN_HREF,
  accountPanelRequested,
  pathWithoutAccountRequest,
} from './account-navigation';

describe('account return navigation', () => {
  it('uses a same-origin relative return path that opens the account panel', () => {
    expect(ACCOUNT_RETURN_PATH).toBe('/?account=1');
    expect(ACCOUNT_SIGN_IN_HREF).toBe('/api/account/session?returnTo=%2F%3Faccount%3D1');
  });

  it('opens only for the explicit account return marker', () => {
    expect(accountPanelRequested('?account=1')).toBe(true);
    expect(accountPanelRequested('?account=0')).toBe(false);
    expect(accountPanelRequested('?other=1')).toBe(false);
  });

  it('consumes only the account marker and preserves other URL state', () => {
    expect(pathWithoutAccountRequest('https://idea.example/?account=1&source=otp#map'))
      .toBe('/?source=otp#map');
    expect(pathWithoutAccountRequest('https://idea.example/explore?source=nav'))
      .toBeNull();
  });
});
