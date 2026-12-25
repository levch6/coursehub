import { lookup } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';

/**
 * Networks no course platform is in (IANA's special-purpose registries): this
 * machine, the private network with the core's Redis, the cloud's metadata
 * service, multicast. IPv4 addresses written as IPv6 match the IPv4 ranges.
 */
const INTERNAL = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  INTERNAL.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 127],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  INTERNAL.addSubnet(network, prefix, 'ipv6');
}

const isInternal = (address: string): boolean =>
  INTERNAL.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');

/** Whether the URL names an internal address itself (`http://169.254.169.254/`). */
export function isInternalUrl(url: URL): boolean {
  // the URL parser has already turned forms like 0x7f.1 into plain addresses
  const host = url.hostname.replace('[', '').replace(']', '');
  return isIP(host) !== 0 && isInternal(host);
}

/** DNS for the connection itself: a name that leads inside is refused, so it cannot change after a check. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, options, (error, address, family) => {
    if (error) {
      callback(error, address, family);
      return;
    }
    const found =
      typeof address === 'string' ? [address] : address.map((a) => a.address);
    if (found.some(isInternal)) {
      callback(new Error(`${hostname} leads to an internal address`), '', 0);
      return;
    }
    callback(null, address, family);
  });
};

const agent = new Agent({ connect: { lookup: publicLookup } });

/** `fetch` that connects to public addresses only, whatever a page or DNS says. */
export const publicFetch = ((input: string | URL, init?: RequestInit) =>
  undiciFetch(input, {
    ...(init as object),
    dispatcher: agent,
  })) as unknown as typeof fetch;
