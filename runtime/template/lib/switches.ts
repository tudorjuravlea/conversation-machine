// switches.ts — switch values from server configuration (SPEC 6.4.22, 16.2): the lock defaults, overridden by
// app/config/switches.json and then by environment variables CM_SWITCH_<ID> (upper case). Only switches the lock
// declares, with values of their type, are kept. A request body is never read.
import type { Lock } from './bot';

export function serverSwitches(lock: Lock, config: Record<string, unknown> = {}, env: Record<string, string | undefined> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const sw of lock.switches as { id: string; type: string; default: unknown; values?: string[] }[]) {
    let v: unknown = sw.default;
    if (Object.prototype.hasOwnProperty.call(config, sw.id)) v = config[sw.id];
    const e = env[`CM_SWITCH_${sw.id.toUpperCase()}`];
    if (e !== undefined) v = sw.type === 'boolean' ? e === 'true' : e;
    const ok = sw.type === 'boolean' ? typeof v === 'boolean' : typeof v === 'string' && (sw.values ?? []).includes(v);
    out[sw.id] = ok ? v : sw.default;
  }
  return out;
}
