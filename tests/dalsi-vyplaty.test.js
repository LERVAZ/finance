import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import { jeVyplata, jeHlavniVyplata, zacatekObdobi } from '../js/vypocty/obdobi.js';
import { nastaveniAkce } from '../js/nastaveni.js';

// Smyšlená data, žádné skutečné částky.
const zaklad = (pohyby = [], dalsi = []) => new PametUloziste({
  config: { moduly: ['utraty'], vyplata_den: 20, vyplata_castka: 15000, dalsi_vyplaty: dalsi }, data: { pohyby } });

test('výplata z druhé práce je výplata, ale ne hlavní (období se řídí jen hlavní)', () => {
  const p = { typ: 'Příjem', datum: '2026-11-05', popis: 'Brigáda', castka: 8000, kategorie: 'Výplata – Brigáda' };
  assert.equal(jeVyplata(p), true);
  assert.equal(jeHlavniVyplata(p), false);
  assert.equal(jeHlavniVyplata({ ...p, kategorie: 'Výplata' }), true);
  assert.equal(jeVyplata({ ...p, kategorie: 'Dar' }), false);
});

test('nejzazší den: výplata zapsaná až o 15 dní dřív začne nové období', () => {
  assert.equal(zacatekObdobi('2026-11', { den: 20, vyplaty: ['2026-11-06'] }), '2026-11-06');
  assert.equal(zacatekObdobi('2026-11', { den: 20, vyplaty: ['2026-11-04'] }), '2026-11-20');
  assert.equal(zacatekObdobi('2026-11', { den: 20, vyplaty: [] }), '2026-11-20');
});

test('hlavní + další výplata: odhad za nezapsané, zapsaná nahradí odhad, rozpis po výplatách', () => {
  const dalsi = [{ id: 'd1', nazev: 'Brigáda', den: 25, castka: 9000 }];
  // nic nezapsané: obě odhadem
  let ctx = vytvorKontext({ store: zaklad([], dalsi), dnes: '2026-11-22' });
  let C = ctx.obdobi(ctx.aktualniKlic);
  assert.equal(C.vyplataSoucet, 24000);
  assert.equal(C.prijmy, 24000);
  assert.deepEqual(C.vyplaty.map((v) => [v.nazev, v.castka, v.odhad]), [['Výplata', 15000, true], ['Výplata – Brigáda', 9000, true]]);
  assert.ok(ctx.kategoriePrijmu().includes('Výplata – Brigáda'));
  assert.equal(ctx.kategoriePrijmu()[ctx.kategoriePrijmu().indexOf('Výplata') + 1], 'Výplata – Brigáda');
  // hlavní přišla dřív (10.), brigáda zapsaná jinou částkou
  const pohyby = [
    { id: 'a', datum: '2026-11-10', typ: 'Příjem', popis: 'Firma', castka: 15500, kategorie: 'Výplata' },
    { id: 'b', datum: '2026-11-25', typ: 'Příjem', popis: 'Brigáda', castka: 8200, kategorie: 'Výplata – Brigáda' },
    { id: 'c', datum: '2026-11-26', typ: 'Výdaj', popis: 'Nákup', castka: 1000, kategorie: 'Jídlo' }
  ];
  ctx = vytvorKontext({ store: zaklad(pohyby, dalsi), dnes: '2026-11-27' });
  C = ctx.obdobi(ctx.aktualniKlic);
  assert.equal(C.hranice.zacatek, '2026-11-10');
  assert.equal(C.vyplataSoucet, 23700);
  assert.equal(C.odhadVyplat, 0);
  assert.equal(C.jinePrijmy, 0);
  assert.equal(C.zbyva, 23700 - 1000);
  // další výplata: odhad podle poslední zapsané
  assert.equal(ctx.dalsiVyplaty()[0].castka, 8200);
});

test('Nastavení: uložení, přidání a odebrání další výplaty', async () => {
  const s = zaklad();
  const ui = {};
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-11-22', ui });
  const app = { store: s };
  nastaveniAkce['nastaveni.dvPridat'](ctx());
  assert.equal(ui.dvNova, true);
  await nastaveniAkce['nastaveni.zaklad'](ctx(), null, { vyplata_den: '20', vyplata_castka: '15000', dv_pocet: '1', dv_id_0: '', dv_nazev_0: ' Brigáda ', dv_den_0: '25', dv_castka_0: '9 000' }, app);
  assert.equal(s.config.dalsi_vyplaty.length, 1);
  assert.equal(s.config.dalsi_vyplaty[0].nazev, 'Brigáda');
  assert.equal(s.config.dalsi_vyplaty[0].castka, 9000);
  assert.equal(ui.dvNova, false);
  await assert.rejects(nastaveniAkce['nastaveni.zaklad'](ctx(), null, { vyplata_den: '20', vyplata_castka: '', dv_pocet: '1', dv_id_0: 'x', dv_nazev_0: 'Brigáda', dv_den_0: '40', dv_castka_0: '' }, app), /1–31/);
  await nastaveniAkce['nastaveni.dvOdebrat'](ctx(), { dataset: { hodnota: '0' } }, {}, app);
  assert.deepEqual(s.config.dalsi_vyplaty, []);
  // bez dalších výplat se do nastavení nic nového nezapíše
  const s2 = new PametUloziste({ config: { moduly: ['utraty'] }, data: { pohyby: [] } });
  await nastaveniAkce['nastaveni.zaklad'](vytvorKontext({ store: s2, dnes: '2026-11-22', ui: {} }), null, { vyplata_den: '15', vyplata_castka: '', dv_pocet: '0' }, { store: s2 });
  assert.equal('dalsi_vyplaty' in s2.config, false);
});
