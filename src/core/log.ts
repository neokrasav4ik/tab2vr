// Step-by-step log. Mirrored to localStorage so that after a crash + F5 you can still see how far it got.

const MAX_LINES = 200;

export type LogListener = (line: string) => void;

export class Log {
  readonly lines: string[] = [];
  /** Log of the previous page load (read once at startup). */
  readonly previous: string[];
  private listeners: LogListener[] = [];
  private errorCount = 0;
  private shown = '';

  constructor(private readonly storageKey: string, private readonly storage: Storage | null = safeLocalStorage()) {
    this.previous = readJson<string[]>(storage, storageKey) ?? [];
  }

  info(...parts: unknown[]): void {
    const text = this.shown = this.note(...parts);
    for (const l of this.listeners) { try { l(text); } catch { /* listener bugs must not break logging */ } }
  }

  /** For the report only, not for the player. */
  note(...parts: unknown[]): string {
    const text = parts.map(stringify).join(' ');
    const line = timestamp() + ' ' + text;
    this.lines.push(line);
    if (this.lines.length > MAX_LINES) this.lines.shift();
    try { this.storage?.setItem(this.storageKey, JSON.stringify(this.lines)); } catch { /* quota / disabled */ }
    try { console.log('%c[tab2vr]', 'color:#4af', text); } catch { /* no console */ }
    return text;
  }

  /** Errors are capped so that a page throwing every frame doesn't flood the log. */
  error(kind: string, message: unknown, where?: string): void {
    if (++this.errorCount > 50) return;
    this.info(kind + ': ' + stringify(message).slice(0, 300) + (where ? ' @ ' + where : ''));
  }

  onLine(l: LogListener): void { this.listeners.push(l); }

  /** The last one for the player. */
  last(): string { return this.shown; }
}

/** Page errors (including ones thrown inside three.js during an XR frame) go into our log too. */
export function capturePageErrors(win: Window, log: Log): void {
  win.addEventListener('error', (e) => {
    if (!e.message) return; // a resource failed to load, not a script error
    log.error('page error', e.message, (e.filename || '').split('/').pop() + ':' + e.lineno);
  });
  win.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string } | string | undefined;
    const m = (typeof r === 'object' && r ? r.message : r) ?? '';
    if (/Receiving end does not exist|AudioContext/.test(String(m))) return; // noise from other extensions / audio
    log.error('unhandled rejection', m);
  });
}

function timestamp(): string { return new Date().toISOString().slice(11, 23); }

function stringify(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.message;
  try { return typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { return String(v); }
}

export function safeLocalStorage(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function readJson<T>(storage: Storage | null, key: string): T | null {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}
