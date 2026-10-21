import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

const canonicalHost = (host) => domainToASCII(host.toLowerCase().replace(/\.$/, ''));

// Match on a DNS label boundary: pedagog.malmo.se belongs to malmo.se,
// whereas notmalmo.se and malmo.se.example.org do not. IPs stay exact-only.
export function isMunicipalHost(hostname, allowedHosts) {
  const host = canonicalHost(hostname);
  if (!host) return false;
  return allowedHosts.some((configuredHost) => {
    const allowedHost = canonicalHost(configuredHost);
    if (!allowedHost) return false;
    if (host === allowedHost) return true;
    if (isIP(allowedHost) || allowedHost.startsWith('[')) return false;
    const root = allowedHost.replace(/^www\./, '');
    return root.includes('.') && (host === root || host.endsWith(`.${root}`));
  });
}
