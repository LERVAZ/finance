/* Zadané stavy účtů: seznam (nejnovější nahoře, označená kotva) a smazání jednoho stavu. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import ucty, { zadaneStavy } from '../js/moduly/ucty.js';
import { zapisTab } from '../js/zalozky.js';

const UCTY = [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }];
const STAVY = () => [
  { id: 'x1', datum: '2026-12-01', ucet_id: 'b', zustatek: 1000, zdroj: 'ručně', zapsano: '2026-12-01 08:00:00' },
  { id: 'x2', datum: '2026-12-01', ucet_id: 's', zustatek: 50000, zdroj: 'ručně' },
  { id: 'x3', datum: '2026-12-14', ucet_id: 'b', zustatek: 3000, zdroj: 'ručně', zapsano: '2026-12-20 10:15:00' },
  { id: 'x4', datum: '2026-12-14', ucet_id: 's', zustatek: 48000, zdroj: 'ručně', zapsano: '2026-12-20 10:15:00' },
  { id: 'x5', datum: '2026-12-10', ucet_id: 's', zustatek: 1, zdroj: 'pohyb' }];

test('zadaneStavy: nejnovější nahoře, bez řádků „pohyb“, kotva u každého účtu', () => {
  const r = zadaneStavy(STAVY(), UCTY, '2026-12-20');
  assert.deepEqual(r.map((s) => s.id), ['x4', 'x3', 'x2', 'x1']);
  assert.deepEqual(r.filter((s) => s.kotva).map((s) => s.id), ['x4', 'x3']);
  assert.equal(r[0].ucet, 'A – Spořicí');
  assert.deepEqual(zadaneStavy(STAVY(), UCTY, '2026-12-20', 'b').map((s) => s.id), ['x3', 'x1']);
  // stav s budoucím datem se ukáže, ale kotvou zatím není
  const r2 = zadaneStavy([...STAVY(), { id: 'x6', datum: '2026-12-30', ucet_id: 'b', zustatek: 9 }], UCTY, '2026-12-20', 'b');
  assert.deepEqual(r2.map((s) => [s.id, s.kotva]), [['x6', false], ['x3', true], ['x1', false]]);
});

test('Zápis → Stavy ukazuje seznam s křížky; smazání stavu ze 14. přepočítá zůstatek od 1.', async () => {
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty'], ucet_vyplaty: 'b', ucet_sporici: 's' }, data: { ucty: UCTY, stavy: STAVY() } });
  const ui = { zapis: 'stavy' };
  let otazka = '';
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-20', ui, potvrd: (t) => { otazka = t; return true; } });
  const h = zapisTab(ctx()).toString();
  assert.match(h, /Zadané stavy účtů/);
  assert.match(h, /data-akce="ucty.smazatStav" data-id="x3"/);
  assert.match(h, /počítá se od něj/);
  assert.match(h, /zapsáno 20\. 12\. 2026 10:15/);
  assert.doesNotMatch(h, /data-id="x5"/);
  assert.equal(ctx().zustatekUctu('b', '2026-12-20'), 3000);
  await ucty.akce['ucty.smazatStav'](ctx(), { dataset: { id: 'x3' } });
  assert.match(otazka, /Smazat stav A – Běžný k 14\. 12\. 2026/);
  assert.ok(!s.data.stavy.some((x) => x.id === 'x3'));
  assert.equal(s.data.stavy.length, 4);
  assert.equal(ctx().zustatekUctu('b', '2026-12-20'), 1000);
});

test('zrušené potvrzení nic nesmaže', async () => {
  const s = new PametUloziste({ config: { moduly: ['ucty'] }, data: { ucty: UCTY, stavy: STAVY() } });
  const ctx = vytvorKontext({ store: s, dnes: '2026-12-20', ui: {}, potvrd: () => false });
  await ucty.akce['ucty.smazatStav'](ctx, { dataset: { id: 'x4' } });
  assert.equal(s.data.stavy.length, 5);
});

test('Účty: tlačítko Zadané stavy rozbalí seznam jen toho účtu', async () => {
  const s = new PametUloziste({ config: { moduly: ['ucty'], ucet_vyplaty: 'b', ucet_sporici: 's' }, data: { ucty: UCTY, stavy: STAVY() } });
  const ui = {};
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-20', ui });
  const p = () => ucty.polozky(ctx()).find((x) => x.id === 's');
  assert.ok(p().tlacitka.some((t) => t.akce === 'ucty.stavy' && t.text === 'Zadané stavy'));
  assert.ok(!p().formular);
  ucty.akce['ucty.stavy'](ctx(), { dataset: { id: 's' } });
  const f = String(p().formular);
  assert.match(f, /data-id="x4"/);
  assert.match(f, /data-id="x2"/);
  assert.doesNotMatch(f, /data-id="x3"/);
  assert.ok(p().tlacitka.some((t) => t.text === 'Skrýt zadané stavy'));
});
