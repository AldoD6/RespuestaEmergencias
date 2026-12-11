import Parser from 'rss-parser';
import { query } from './db.js';

// Enlaces y teléfonos oficiales de Perú que se muestran siempre en la app.
export const OFFICIAL_LINKS = [
  { name: 'SENAMHI – Avisos meteorológicos', url: 'https://www.senamhi.gob.pe/?p=aviso-meteorologico' },
  { name: 'INDECI – Instituto Nacional de Defensa Civil', url: 'https://www.gob.pe/indeci' },
  { name: 'COEN – Centro de Operaciones de Emergencia Nacional', url: 'https://coen.indeci.gob.pe' },
  { name: 'ANA – Autoridad Nacional del Agua', url: 'https://www.gob.pe/ana' },
];

export const EMERGENCY_NUMBERS = [
  { name: 'INDECI / COEN', number: '115' },
  { name: 'Bomberos', number: '116' },
  { name: 'SAMU (urgencias médicas)', number: '106' },
  { name: 'Policía Nacional', number: '105' },
];

/**
 * Los feeds se configuran con OFFICIAL_FEEDS (JSON): [{"name":"INDECI","url":"https://.../rss"}]
 * Solo se aceptan URLs https. Cada ítem queda atribuido a su fuente.
 */
export function loadFeedConfig() {
  const raw = process.env.OFFICIAL_FEEDS;
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return list.filter((f) => f?.name && typeof f.url === 'string' && f.url.startsWith('https://'));
  } catch {
    console.error('OFFICIAL_FEEDS no es JSON válido');
    return [];
  }
}

export async function refreshOfficial(feeds = loadFeedConfig()) {
  const parser = new Parser({ timeout: 15000 });
  const results = [];
  for (const feed of feeds) {
    try {
      const data = await parser.parseURL(feed.url);
      for (const it of data.items.slice(0, 30)) {
        if (!it.link || !it.title) continue;
        const date = it.isoDate ? new Date(it.isoDate) : null;
        await query(
          `INSERT INTO official_items (source, title, link, summary, published_at)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT (source, link) DO NOTHING`,
          [feed.name, it.title.slice(0, 300), it.link, (it.contentSnippet ?? '').slice(0, 600), date],
        );
      }
      results.push({ source: feed.name, ok: true });
    } catch (e) {
      console.error(`Feed ${feed.name} falló:`, e.message);
      results.push({ source: feed.name, ok: false });
    }
  }
  return results;
}

export function startOfficialRefresh(minutes = 15) {
  if (loadFeedConfig().length === 0) return;
  refreshOfficial();
  setInterval(refreshOfficial, minutes * 60_000).unref();
}
