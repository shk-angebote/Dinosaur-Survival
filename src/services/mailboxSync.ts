/**
 * Ein Abgleich-Durchlauf zwischen Browser-Postfach und Server.
 * Ohne Browser-Abhängigkeiten, damit er mit zwei "Geräten" getestet werden kann.
 */
import type { MailEntry } from '../shared/mailboxStore.ts';
import { diffMailbox, mailFlags, sanitizeMail, type MailSynced } from '../shared/mailSync.ts';

const STATE_KEY = 'glut_mailbox_sync_v1';
const BACKUP_PREFIX = 'glut_mailbox_backup_';

export interface MailboxSyncDeps {
  uid: string;
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  read(): MailEntry[];
  replace(entries: MailEntry[]): void;
  post(req: { upsert: MailEntry[]; remove: string[]; rev: number }): Promise<{ rev: number; entries?: MailEntry[] }>;
}

interface SyncState {
  uid: string;
  rev: number;
  synced: MailSynced;
}

const parse = <T>(raw: string | null, fallback: T): T => {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export async function runMailboxSync(deps: MailboxSyncDeps): Promise<void> {
  let state = parse<SyncState | null>(deps.storage.getItem(STATE_KEY), null);
  if (!state || state.uid !== deps.uid) {
    // Anderes Konto in diesem Browser: dessen Briefe beiseitelegen, nichts vermischen.
    if (state) {
      deps.storage.setItem(BACKUP_PREFIX + state.uid, JSON.stringify(deps.read()));
      deps.replace(parse<MailEntry[]>(deps.storage.getItem(BACKUP_PREFIX + deps.uid), []));
    }
    state = { uid: deps.uid, rev: -1, synced: {} };
    deps.storage.setItem(STATE_KEY, JSON.stringify(state));
  }

  const diff = diffMailbox(deps.read(), state.synced);
  const res = await deps.post({ ...diff, rev: state.rev });

  const acked: MailSynced = { ...state.synced };
  for (const m of diff.upsert) acked[m.id] = mailFlags(m);
  for (const id of diff.remove) delete acked[id];

  if (res.entries) {
    // Stand nach der Anfrage: währenddessen kann der Spieler gelesen, gelöscht oder Neues bekommen haben.
    const now = deps.read();
    const byId = new Map(now.map((m) => [m.id, m]));
    const onServer = new Set(res.entries.map((m) => m.id));
    const unsent = (m: MailEntry) => acked[m.id] !== mailFlags(m);
    const synced: MailSynced = {};
    const merged: MailEntry[] = [];

    for (const remote of res.entries) {
      const local = byId.get(remote.id);
      if (!local && acked[remote.id] !== undefined) {
        synced[remote.id] = acked[remote.id]; // gerade lokal gelöscht, wird beim nächsten Mal gemeldet
        continue;
      }
      if (local && acked[local.id] !== undefined && unsent(local)) {
        synced[remote.id] = acked[local.id];
        merged.push(local);
      } else {
        synced[remote.id] = mailFlags(remote);
        merged.push(remote);
      }
    }
    // Nur lokal vorhanden: noch nie gemeldet oder zu groß. Bekannte, die fehlen, wurden woanders gelöscht.
    for (const m of now) if (!onServer.has(m.id) && (acked[m.id] === undefined || !sanitizeMail(m))) merged.push(m);

    state = { uid: deps.uid, rev: res.rev, synced };
    deps.replace(merged.sort((a, b) => b.createdAt - a.createdAt));
  } else {
    state = { uid: deps.uid, rev: res.rev, synced: acked };
  }
  deps.storage.setItem(STATE_KEY, JSON.stringify(state));
}
