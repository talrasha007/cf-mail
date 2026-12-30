import { parseAuthenticationResults } from '@lacspace/mail-auth';
import { addressParser, type Email } from 'postal-mime';
import { validDomain } from '../shared/mail.ts';

// With Cloudflare as the receiving MX, only the first Authentication-Results
// field is eligible. Later fields can be supplied by the sender.
export function authenticatedSender(mail: Email): string | null {
  const first = mail.headers.find((h) => h.key === 'authentication-results')?.value;
  const from = mail.headers.filter((h) => h.key === 'from');
  const address = mail.from?.address?.trim().toLowerCase();
  if (!first || !address || from.length !== 1 || !/^[^\s@]+@[^\s@]+$/.test(address)) return null;
  const domain = address.split('@')[1];
  if (!validDomain(domain) || addressParser(from[0].value).length !== 1) return null;
  const auth = parseAuthenticationResults({ authenticationResults: first });
  if (auth.authservId !== 'mx.cloudflare.net' || auth.dmarc !== 'pass') return null;
  if (auth.headerFrom && auth.headerFrom.toLowerCase() !== domain) return null;
  return address;
}
