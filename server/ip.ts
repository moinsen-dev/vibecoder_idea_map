import { createHmac } from 'node:crypto';
import ipaddr from 'ipaddr.js';

export function normalizeClientAddress(input: string): string {
  let value = input.trim();
  if (value.startsWith('::ffff:')) value = value.slice(7);
  const zone = value.indexOf('%');
  if (zone >= 0) value = value.slice(0, zone);
  const parsed = ipaddr.parse(value);
  if (parsed.kind() === 'ipv4') return parsed.toNormalizedString();

  const bytes = parsed.toByteArray();
  for (let index = 8; index < bytes.length; index += 1) bytes[index] = 0;
  return `${ipaddr.fromByteArray(bytes).toNormalizedString()}/64`;
}

export function deriveClientKey(address: string, secret: string): string {
  const normalized = normalizeClientAddress(address);
  return createHmac('sha256', secret).update(normalized).digest('hex');
}
