// no-network.ts — every test runs offline: an outbound fetch or socket fails the test (PLAN step 15 check).
import net from 'node:net';

const refuse = (what: string) => { throw new Error(`network access is not allowed in tests (${what})`); };
globalThis.fetch = (async (input: unknown) => refuse(`fetch ${String(input)}`)) as typeof fetch;
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
  const [opts] = args as [{ path?: string } | number | string];
  if (typeof opts === 'object' && opts && 'path' in opts && opts.path) return connect.apply(this, args as never);
  return refuse('socket connect');
} as typeof net.Socket.prototype.connect;
