import { openDB } from 'idb';
import { api, ApiError, type NeedDraft } from './api';

// Reportes guardados en el teléfono hasta que haya conexión.
const dbp = openDB('emergencias', 1, {
  upgrade(db) {
    db.createObjectStore('outbox', { keyPath: 'client_id' });
  },
});

export async function submitNeed(draft: NeedDraft): Promise<'sent' | 'queued'> {
  try {
    await api('/needs', { method: 'POST', body: draft });
    return 'sent';
  } catch (e) {
    // Error del servidor por datos inválidos: no tiene sentido reintentar.
    if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) throw e;
    await (await dbp).put('outbox', draft);
    return 'queued';
  }
}

export async function pendingCount(): Promise<number> {
  return (await dbp).count('outbox');
}

export async function flushOutbox(): Promise<number> {
  const db = await dbp;
  let sent = 0;
  for (const draft of (await db.getAll('outbox')) as NeedDraft[]) {
    try {
      await api('/needs', { method: 'POST', body: draft });
      await db.delete('outbox', draft.client_id);
      sent++;
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        await db.delete('outbox', draft.client_id); // rechazado de forma definitiva
      } else break; // sin red o servidor caído: se reintenta luego
    }
  }
  return sent;
}
