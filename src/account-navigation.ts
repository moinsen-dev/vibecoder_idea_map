export const ACCOUNT_RETURN_PATH = '/?account=1';

export const ACCOUNT_SIGN_IN_HREF =
  `/api/account/session?returnTo=${encodeURIComponent(ACCOUNT_RETURN_PATH)}`;

export function accountPanelRequested(search: string): boolean {
  return new URLSearchParams(search).get('account') === '1';
}

export function pathWithoutAccountRequest(href: string): string | null {
  const url = new URL(href);
  if (!accountPanelRequested(url.search)) return null;
  url.searchParams.delete('account');
  return `${url.pathname}${url.search}${url.hash}`;
}
