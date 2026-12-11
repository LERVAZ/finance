import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import { nastaveniAkce, coSmazatOd } from '../js/nastaveni.js';

// Smyšlená data, žádné skutečné částky.
function data() {
  return new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'], vyplata_den: 15 },
    data: {
      ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }],
      stavy: [{ id: 's1', datum: '2026-11-01', ucet_id: 'b', zustatek: 5000 }, { id: 's2', datum: '2026-12-05', ucet_id: 'b', zustatek: 9000 }],
      pohyby: [
        { id: 'p1', datum: '2026-11-03', typ: 'Výdaj', popis: 'Nákup', castka: 100 },
        { id: 'p2', datum: '2026-11-10', typ: 'Příjem', popis: 'Firma', castka: 20000, kategorie: 'Výplata' },
        { id: 'p3', datum: '2026-11-10', typ: 'Výdaj', popis: 'Kino', castka: 300 },
        { id: 'p4', datum: '2026-12-02', typ: 'Výdaj', popis: 'Benzín', castka: 900 }
      ],
      trvale_platby: [{ id: 't1', den: 20, nazev: 'Nájem', castka: 8000, typ: 'Výdaj', aktivni: true }]
    } });
}

test('co smazat od data: platby a stavy s datem od dne (včetně)', () => {
  const s = data();
  const co = coSmazatOd({ pohyby: s.data.pohyby, stavy: s.data.stavy, od: '2026-11-10' });
  assert.deepEqual(co.pohyby.map((p) => p.id), ['p2', 'p3', 'p4']);
  assert.deepEqual(co.stavy.map((x) => x.id), ['s2']);
});

test('vrátit zápisy od poslední výplaty; zrušený dotaz nic nesmaže', async () => {
  const s = data();
  const ui = {};
  const app = { store: s };
  const ctx = (potvrd = () => true) => vytvorKontext({ store: s, dnes: '2026-12-11', ui, potvrd });
  assert.equal(await nastaveniAkce['nastaveni.vratit'](ctx(() => false), null, {}, app), false);
  assert.equal(s.data.pohyby.length, 4);
  await nastaveniAkce['nastaveni.vratit'](ctx(), null, {}, app);
  assert.deepEqual(s.data.pohyby.map((p) => p.id), ['p1']);
  assert.deepEqual(s.data.stavy.map((x) => x.id), ['s1']);
  assert.equal(s.data.trvale_platby.length, 1);
});

test('vrátit zápisy od vybraného dne – nejvýš měsíc zpátky', async () => {
  const s = data();
  const ui = {};
  const app = { store: s };
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-11', ui, potvrd: () => true });
  nastaveniAkce['nastaveni.vratOd'](ctx(), { value: '2026-10-01' });
  await assert.rejects(nastaveniAkce['nastaveni.vratit'](ctx(), null, {}, app), /měsíc zpátky/);
  nastaveniAkce['nastaveni.vratOd'](ctx(), { value: '2026-12-01' });
  await nastaveniAkce['nastaveni.vratit'](ctx(), null, {}, app);
  assert.deepEqual(s.data.pohyby.map((p) => p.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(s.data.stavy.map((x) => x.id), ['s1']);
});

test('smazat všechna data: jen po napsání SMAZAT, nastavení zůstane', async () => {
  const s = data();
  const app = { store: s };
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-11', ui: {}, potvrd: () => true });
  await assert.rejects(nastaveniAkce['nastaveni.smazatVse'](ctx(), null, { potvrzeni: 'ano' }, app), /SMAZAT/);
  assert.equal(s.data.pohyby.length, 4);
  await nastaveniAkce['nastaveni.smazatVse'](ctx(), null, { potvrzeni: ' smazat ' }, app);
  assert.equal(s.data.pohyby.length, 0);
  assert.equal(s.data.ucty.length, 0);
  assert.equal(s.data.trvale_platby.length, 0);
  assert.equal(s.config.vyplata_den, 15);
});

test('smazat všechna data zruší výběr účtů a Drobných', async () => {
  const s = data();
  s.config.ucet_vyplaty = 'b'; s.config.ucet_sporici = 'x'; s.config.drobne = { od: '2026-12-01', investice_id: 'f' };
  await nastaveniAkce['nastaveni.smazatVse'](vytvorKontext({ store: s, dnes: '2026-12-11', ui: {}, potvrd: () => true }), null, { potvrzeni: 'SMAZAT' }, { store: s });
  assert.equal(s.config.ucet_vyplaty, '');
  assert.equal(s.config.ucet_sporici, '');
  assert.equal(s.config.drobne, '');
});
