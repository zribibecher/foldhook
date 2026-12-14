/**
 * Local-only persistence: drafts + settings in localStorage. Nothing leaves the browser.
 * Inside the extension, chrome.storage.local mirrors the same keys and restoreFromChromeStorage
 * copies them back on start, so drafts survive clearing site data.
 *
 * The Gemini key: on the website it lives in sessionStorage (gone when the tab closes) unless the
 * user ticks "Remember my key". The site shares its origin with other GitHub Pages projects, so
 * localStorage there isn't private to Foldhook. The extension has its own origin and always remembers.
 */

export interface Draft {
  id: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
}

export interface Settings {
  theme: 'dark' | 'light';
  previewDevice: 'mobile' | 'desktop';
  displayName: string;
  headline: string;
  geminiKey: string;
  geminiModel: string;
  /** Website only: keep the key after the tab closes. The extension always keeps it. */
  rememberKey: boolean;
}

const DRAFTS_KEY = 'scrollstop.v2.drafts';
const ACTIVE_KEY = 'scrollstop.v2.active';
const SETTINGS_KEY = 'scrollstop.v2.settings';
const SESSION_KEY = 'scrollstop.v2.key';
/** Draft imports above these limits are refused: a real export is a few KB per draft. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_DRAFTS = 500;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  previewDevice: 'mobile',
  displayName: '',
  headline: '',
  geminiKey: '',
  geminiModel: 'gemini-3.6-flash',
  rememberKey: false
};

const hasChromeStorage = () => typeof chrome !== 'undefined' && !!chrome.storage?.local;
/** True inside the extension (side panel), which has an origin of its own. */
export const isExtension = hasChromeStorage;

// Saves can fail (storage full after a big import, private mode). Studio listens and tells the user.
const saveErrorListeners = new Set<() => void>();
export function onSaveError(fn: () => void) {
  saveErrorListeners.add(fn);
  return () => { saveErrorListeners.delete(fn); };
}
const reportSaveError = () => saveErrorListeners.forEach((fn) => fn());

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or privacy mode: keep working in memory, but say so.
    reportSaveError();
  }
  if (hasChromeStorage()) chrome.storage.local.set({ [key]: value }).catch(reportSaveError);
}

/**
 * Extension only: copies keys from chrome.storage.local back into localStorage when they are
 * missing there (site data cleared), so the synchronous loaders below see them. Call before render.
 */
export async function restoreFromChromeStorage() {
  if (!hasChromeStorage()) return;
  try {
    const keys = [DRAFTS_KEY, ACTIVE_KEY, SETTINGS_KEY];
    const saved = await chrome.storage.local.get(keys);
    for (const key of keys) {
      if (saved[key] !== undefined && localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(saved[key]));
    }
  } catch {
    /* storage unavailable: start from localStorage alone */
  }
}

export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function makeDraft(content = ''): Draft {
  const now = Date.now();
  return { id: newId(), content, createdAt: now, updatedAt: now };
}

export function loadDrafts(): Draft[] {
  let drafts = read<Draft[]>(DRAFTS_KEY, []);
  if (drafts.length === 0) {
    // Migrate the single v1 draft so returning users keep their work.
    const legacy = localStorage.getItem('scrollstop_draft') || localStorage.getItem('boldlock_draft');
    drafts = [makeDraft(legacy || '')];
    write(DRAFTS_KEY, drafts);
  }
  return drafts;
}

/**
 * Another tab or side panel saved drafts. Returns its drafts when the `storage` event is about the
 * drafts key and holds a usable list, else null. Studio swaps them in so this instance doesn't later
 * overwrite them with a stale copy. Identical JSON fires no event, so two instances can't ping-pong.
 */
export function draftsFromStorageEvent(e: { key: string | null; newValue: string | null }): Draft[] | null {
  if (e.key !== DRAFTS_KEY || !e.newValue) return null;
  try {
    const list: unknown = JSON.parse(e.newValue);
    if (!Array.isArray(list) || list.length === 0) return null;
    const ok = list.filter((d): d is Draft => !!d && typeof d === 'object' && typeof (d as Draft).id === 'string' && typeof (d as Draft).content === 'string');
    return ok.length ? ok : null;
  } catch {
    return null;
  }
}

export function saveDrafts(drafts: Draft[]) {
  write(DRAFTS_KEY, drafts);
}

export function loadActiveId(drafts: Draft[]): string {
  const id = read<string>(ACTIVE_KEY, '');
  return drafts.some((d) => d.id === id) ? id : drafts[0].id;
}

export function saveActiveId(id: string) {
  write(ACTIVE_KEY, id);
}

export function loadSettings(): Settings {
  const stored = read<Partial<Settings>>(SETTINGS_KEY, {});
  const s = { ...DEFAULT_SETTINGS, ...stored };
  // Old builds stored the placeholder text as real values; treat them as empty.
  if (s.displayName === 'Your Name') s.displayName = '';
  if (s.headline === 'What you do, in a few words') s.headline = '';
  const legacy = localStorage.getItem('scrollstop_gemini_key');
  if (!s.geminiKey && legacy) s.geminiKey = legacy;
  // A key saved by an older build was saved on purpose: keep remembering it until the user unticks.
  if (stored.rememberKey === undefined && s.geminiKey) s.rememberKey = true;
  if (!s.geminiKey) s.geminiKey = sessionGet(SESSION_KEY);
  return s;
}

export function saveSettings(s: Settings) {
  const remember = s.rememberKey || hasChromeStorage();
  write(SETTINGS_KEY, remember ? s : { ...s, geminiKey: '' });
  if (remember || !s.geminiKey) sessionDel(SESSION_KEY);
  else sessionSet(SESSION_KEY, s.geminiKey);
  localStorage.removeItem('scrollstop_gemini_key');
}

function sessionGet(key: string) {
  try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
}
function sessionSet(key: string, value: string) {
  try { sessionStorage.setItem(key, value); } catch { /* blocked: the key lives in memory for this visit */ }
}
function sessionDel(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* nothing to remove */ }
}

/** Title for lists: first non-empty line, styling stripped by the caller if needed. */
export function draftTitle(content: string) {
  const line = content.split('\n').find((l) => l.trim()) || '';
  return line.trim().slice(0, 80) || 'Untitled draft';
}

export function exportDrafts(drafts: Draft[]) {
  const blob = new Blob([JSON.stringify({ app: 'scrollstop', version: 2, drafts }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `foldhook-drafts-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const timestamp = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15 ? v : Date.now());

export async function importDrafts(file: File): Promise<Draft[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('That file is over 2 MB. Pick a Foldhook drafts export.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Not a Foldhook drafts file');
  }
  const list: unknown[] | undefined = Array.isArray(data) ? data : (data as { drafts?: unknown[] } | null)?.drafts;
  if (!Array.isArray(list)) throw new Error('Not a Foldhook drafts file');
  const drafts = list.filter((d): d is Draft => !!d && typeof d === 'object' && typeof (d as Draft).content === 'string');
  if (drafts.length > MAX_IMPORT_DRAFTS) throw new Error(`That file has ${drafts.length} drafts. The limit is ${MAX_IMPORT_DRAFTS} per import.`);
  return drafts.map((d) => ({ ...makeDraft(d.content), createdAt: timestamp(d.createdAt), updatedAt: timestamp(d.updatedAt), pinned: d.pinned === true }));
}
