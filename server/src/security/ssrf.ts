import net from 'node:net';

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // loopback / RFC1918
  if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const l = ip.toLowerCase();
  if (l === '::1' || l === '::') return true;
  if (l.startsWith('fc') || l.startsWith('fd')) return true; // unique local
  if (l.startsWith('fe80:')) return true; // link-local
  if (l.startsWith('::ffff:')) return isPrivateIpv4(l.slice(7));
  return false;
}

export function validateSafePublicUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Blocked protocol "${parsed.protocol}". Only http/https allowed.` };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: `Blocked internal hostname "${host}".` };
  }
  if (host === 'metadata.google.internal' || host === '169.254.169.254') {
    return { ok: false, reason: 'Blocked cloud metadata endpoint.' };
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4 && isPrivateIpv4(host)) {
    return { ok: false, reason: `Blocked private IPv4 address "${host}".` };
  }
  if (ipVer === 6 && isPrivateIpv6(host)) {
    return { ok: false, reason: `Blocked private IPv6 address "${host}".` };
  }
  return { ok: true, url: parsed };
}
