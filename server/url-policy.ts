import ipaddr from 'ipaddr.js';
import { AppError } from './errors.js';

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'trk',
]);

export function normalizePublicUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError('INVALID_URL', 'Enter a valid public HTTP or HTTPS URL.', 400);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppError('INVALID_URL', 'Only HTTP and HTTPS URLs are accepted.', 400);
  }
  if (url.username || url.password) {
    throw new AppError('URL_POLICY_BLOCKED', 'URLs containing credentials are not accepted.', 400);
  }
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'https:' && url.port === '443') || (url.protocol === 'http:' && url.port === '80')) {
    url.port = '';
  }
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_') || TRACKING_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  return url;
}

export function isSafeAddress(address: string): boolean {
  let parsed: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    parsed = ipaddr.process(address);
  } catch {
    return false;
  }
  const range = parsed.range();
  if (parsed.kind() === 'ipv4') return range === 'unicast';
  return range === 'unicast';
}

export function assertSafeAddresses(addresses: readonly string[]): void {
  if (addresses.length === 0 || addresses.some((address) => !isSafeAddress(address))) {
    throw new AppError('URL_POLICY_BLOCKED', 'The source resolves to a non-public network address.', 400);
  }
}

export function assertSafeRedirect(from: URL, to: URL): void {
  if (from.protocol === 'https:' && to.protocol === 'http:') {
    throw new AppError('URL_POLICY_BLOCKED', 'HTTPS sources may not redirect to HTTP.', 400);
  }
}
