// ntfy.sh transport: publish sealed messages, read the cache, follow live (SSE).
import { open, seal, topicOf } from './crypto.ts';

export const NTFY = 'https://ntfy.sh';

export interface Cmd { t: 'cmd'; c: 'claim' | 'name' | 'aura'; d?: string; v?: string; ts: number }
export interface Incoming<T> { time: number; data: T }

export async function publish(code: string, obj: unknown): Promise<boolean> {
  try {
    const topic = await topicOf(code);
    const r = await fetch(`${NTFY}/${topic}`, { method: 'POST', body: await seal(code, obj) });
    return r.ok;
  } catch {
    return false;
  }
}

/** All cached messages since `since` (unix seconds, 0 = everything ntfy still has). */
export async function poll<T>(code: string, since = 0): Promise<Incoming<T>[]> {
  const topic = await topicOf(code);
  const r = await fetch(`${NTFY}/${topic}/json?poll=1&since=${since > 0 ? since : 'all'}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const out: Incoming<T>[] = [];
  for (const line of (await r.text()).split('\n')) {
    if (!line.trim()) continue;
    try {
      const m = JSON.parse(line);
      if (m.event !== 'message' || typeof m.message !== 'string') continue;
      const data = await open<T>(code, m.message);
      if (data) out.push({ time: m.time, data });
    } catch { /* skip */ }
  }
  return out;
}

/** Live messages. Returns a stop function. Reconnects on its own (EventSource). */
export function follow<T>(code: string, onMsg: (m: Incoming<T>) => void, onState?: (ok: boolean) => void): () => void {
  let es: EventSource | null = null;
  let stopped = false;
  topicOf(code).then((topic) => {
    if (stopped) return;
    es = new EventSource(`${NTFY}/${topic}/sse`);
    es.onopen = () => onState?.(true);
    es.onerror = () => onState?.(false);
    es.onmessage = async (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.event !== 'message') return;
        const data = await open<T>(code, m.message);
        if (data) onMsg({ time: m.time, data });
      } catch { /* skip */ }
    };
  });
  return () => { stopped = true; es?.close(); };
}
