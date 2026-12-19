/* Ruční převod ze spořicího na běžný (typ „Převod ze spořicího“): zase jde zapsat ve formuláři, není výdaj. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import utraty from '../js/moduly/utraty.js';

const store = (pohyby = []) => new PametUloziste({
  config: { moduly: ['ucty', 'utraty'], ucet_vyplaty: 'b', ucet_sporici: 's', vyplata_den: 15, vyplata_castka: 10000, bezny_minimum: 500 },
  data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 500, zdroj: 'ručně' }, { datum: '2026-12-10', ucet_id: 's', zustatek: 50000, zdroj: 'ručně' }],
    pohyby } });

test('formulář nabízí Převod ze spořicího, předvybere spořicí účet', () => {
  const ctx = vytvorKontext({ store: store(), dnes: '2026-12-19', ui: {} });
  const f = utraty.zapis[0].render(ctx).toString();
  assert.match(f, /<option value="Převod ze spořicího"/);
  assert.doesNotMatch(f, /<option value="Ze spořicího"/); // starý typ dál jen u starých zápisů
  const ctx2 = vytvorKontext({ store: store(), dnes: '2026-12-19', ui: { predvyplnit: { typ: 'Převod ze spořicího' } } });
  const f2 = utraty.zapis[0].render(ctx2).toString();
  assert.match(f2, /Ze spořicího účtu/);
  assert.match(f2, /<option value="s" selected>/);
});

test('převod 3000 ze spořicího: běžný +3000, výdaj 2000 jde z běžného, útrata to není', async () => {
  const s = store([{ id: '1', datum: '2026-12-15', typ: 'Příjem', castka: 10000, kategorie: 'Výplata', zapsano: '2026-12-15 08:00:00' },
    { id: '2', datum: '2026-12-15', typ: 'Na spořicí', castka: 10000, zapsano: '2026-12-15 08:01:00' }]);
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-19', ui: {} });
  await utraty.akce['utraty.pridat'](ctx(), null, { typ: 'Převod ze spořicího', popis: 'Na trvalé', castka: '3000', datum: '2026-12-18', ucet_id: 's', kategorie: '' });
  const z = s.data.pohyby.at(-1);
  assert.equal(z.typ, 'Převod ze spořicího'); assert.equal(z.ucet_id, 's'); assert.equal(z.kategorie, '');
  await utraty.akce['utraty.pridat'](ctx(), null, { typ: 'Výdaj', popis: 'Nákup', castka: '2000', datum: '2026-12-19', ucet_id: 'b', kategorie: 'Jídlo' });
  const c = ctx();
  assert.equal(c.zustatekUctu('b', '2026-12-19'), 500 + 3000 - 2000);
  assert.equal(c.zustatekUctu('s', '2026-12-19'), 50000 + 10000 - 3000);
  const C = c.obdobi(c.aktualniKlic);
  assert.equal(C.dorovnano, 0);
  assert.equal(C.zeSporiciho, 3000);
  assert.equal(C.vydaje, 2000);
});

test('převod ze spořicího s vybraným běžným účtem je chyba', async () => {
  const s = store();
  const ctx = vytvorKontext({ store: s, dnes: '2026-12-19', ui: {} });
  await assert.rejects(utraty.akce['utraty.pridat'](ctx, null, { typ: 'Převod ze spořicího', castka: '100', datum: '2026-12-19', ucet_id: 'b' }), /vyber spořicí účet/);
});
