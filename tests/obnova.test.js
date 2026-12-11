import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SheetsUloziste } from '../js/uloziste/sheets.js';

// Falešný Google (Sheets + Drive) v paměti – smyšlená data.
function falesnyGoogle(tabulky) {
  const id = { n: 0 };
  const rozsah = (r) => { const m = /^'((?:[^']|'')+)'(?:!([A-Z]+)(\d+)?)?/.exec(decodeURIComponent(r)); return { t: m[1].replace(/''/g, "'"), radek: m[3] ? Number(m[3]) : 1 }; };
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url);
    const body = o.body ? JSON.parse(o.body) : null;
    const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    let m;
    if ((m = /\/spreadsheets\/([^/:]+)$/.exec(u.pathname))) {
      const ss = tabulky[m[1]];
      return ok({ properties: { title: ss.title }, sheets: Object.keys(ss.listy).map((t, i) => ({ properties: { sheetId: i, title: t } })) });
    }
    if ((m = /\/spreadsheets\/([^/]+)\/values:batchGet$/.exec(u.pathname))) {
      const ss = tabulky[m[1]];
      return ok({ valueRanges: u.searchParams.getAll('ranges').map((r) => ({ values: ss.listy[rozsah(r).t].map((x) => [...x]) })) });
    }
    if ((m = /\/spreadsheets\/([^/]+)\/values:batchClear$/.exec(u.pathname))) {
      const ss = tabulky[m[1]];
      body.ranges.forEach((r) => { const { t, radek } = rozsah(r); ss.listy[t] = ss.listy[t].slice(0, radek - 1); });
      return ok({});
    }
    if ((m = /\/spreadsheets\/([^/]+)\/values:batchUpdate$/.exec(u.pathname))) {
      const ss = tabulky[m[1]];
      body.data.forEach((d) => { const { t, radek } = rozsah(d.range); d.values.forEach((row, i) => { ss.listy[t][radek - 1 + i] = row; }); });
      return ok({});
    }
    throw new Error('neznámé volání ' + url);
  };
  return id;
}

test('návrat k záloze: data a nastavení podle zálohy, sloupce podle hlaviček, chybějící list se vyprázdní', async () => {
  const tab = {
    ted: { title: 'Data', listy: {
      _config: [['klic', 'hodnota'], ['vyplata_den', 20], ['moduly', '["ucty"]']],
      ucty: [['id', 'banka', 'nazev', 'typ'], ['u2', 'B', 'Nový', 'bezny']],
      pohyby: [['id', 'datum', 'popis', 'castka', 'typ', 'kategorie', 'ucet_id', 'zdroj', 'banka_tx_id', 'poznamka', 'zapsano'], ['p9', 46000, 'Pozdější', 50, 'Výdaj', '', '', '', '', '', '']],
      stavy: [['id', 'datum', 'ucet_id', 'zustatek'], ['s9', 46000, 'u2', 5]]
    } },
    zal: { title: 'Data – záloha', listy: {
      _config: [['klic', 'hodnota'], ['vyplata_den', 15]],
      // jiné pořadí sloupců a chybí zapsano
      pohyby: [['datum', 'id', 'castka', 'popis', 'typ'], [45999, 'p1', 120, 'Obchod', 'Výdaj'], [], [45998, 'p2', 80, 'Pekárna', 'Výdaj']],
      ucty: [['id', 'banka', 'nazev', 'typ'], ['u1', 'A', 'Běžný', 'bezny']]
    } }
  };
  falesnyGoogle(tab);
  const s = new SheetsUloziste(async () => 'x', 'ted');
  await s.nacti();
  assert.equal(s.config.vyplata_den, 20);
  await s.obnovZeZalohy('zal');
  assert.equal(s.config.vyplata_den, 15);
  assert.equal(s.config.moduly, undefined);
  assert.deepEqual(s.data.pohyby.map((p) => [p.id, p.popis, p.castka]), [['p1', 'Obchod', 120], ['p2', 'Pekárna', 80]]);
  assert.deepEqual(tab.ted.listy.pohyby[0], ['id', 'datum', 'popis', 'castka', 'typ', 'kategorie', 'ucet_id', 'zdroj', 'banka_tx_id', 'poznamka', 'zapsano']);
  assert.deepEqual(s.data.ucty.map((u) => u.id), ['u1']);
  assert.equal(s.data.stavy.length, 0);
});

test('návrat k souboru, který není záloha aplikace, nic nezmění', async () => {
  const tab = {
    ted: { title: 'Data', listy: { _config: [['klic', 'hodnota'], ['vyplata_den', 20]], ucty: [['id', 'nazev'], ['u1', 'A']] } },
    cizi: { title: 'Cizí', listy: { List1: [['a', 'b']] } }
  };
  falesnyGoogle(tab);
  const s = new SheetsUloziste(async () => 'x', 'ted');
  await s.nacti();
  await assert.rejects(s.obnovZeZalohy('cizi'), /nevypadá jako záloha/);
  assert.equal(tab.ted.listy.ucty.length, 2);
});
