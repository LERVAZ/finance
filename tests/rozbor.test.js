import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rozsahUtrat, utratyZaRozsah, TRVALE } from '../js/vypocty/rozbor.js';
import { pridejKategorii, KATEGORIE_VYCHOZI } from '../js/texty.js';

// smyšlená data
const pohyby = [
  { id: '1', datum: '2026-10-20', typ: 'Výdaj', castka: 1200, kategorie: 'Auto (tankování, servis)', popis: 'Benzín' },
  { id: '2', datum: '2026-11-02', typ: 'Výdaj', castka: 800, kategorie: 'Jídlo', popis: 'Nákup' },
  { id: '3', datum: '2026-11-10', typ: 'Výdaj', castka: 3500, kategorie: 'Auto (tankování, servis)', popis: 'Servis' },
  { id: '4', datum: '2026-11-12', typ: 'Ze spořicího', castka: 500, kategorie: '', popis: 'Dárek' },
  { id: '5', datum: '2026-11-12', typ: 'Na spořicí', castka: 9000 },
  { id: '6', datum: '2026-11-15', typ: 'Příjem', castka: 40000, popis: 'Výplata' }
];
const trvale = [
  { nazev: 'Nájem', den: 16, castka: 10000, typ: 'Výdaj', ucet_id: 'b' },
  { nazev: 'Z jiného účtu', den: 16, castka: 7000, typ: 'Výdaj', ucet_id: 'r' },
  { nazev: 'Podnájem', den: 16, castka: 3000, typ: 'Příjem', ucet_id: 'b' },
  { nazev: 'Pozastavená', den: 16, castka: 50, typ: 'Výdaj', ucet_id: 'b', aktivni: false }
];

test('rozsah: rychlé volby a vlastní období', () => {
  const z = { dnes: '2026-11-27', vyplataDen: 15, aktualniKlic: '2026-11' };
  assert.deepEqual(rozsahUtrat('obdobi', z), { od: '2026-11-15', do: '2026-12-14' });
  assert.deepEqual(rozsahUtrat('minule', z), { od: '2026-10-15', do: '2026-11-14' });
  assert.deepEqual(rozsahUtrat('3m', z), { od: '2026-08-28', do: '2026-11-27' });
  assert.deepEqual(rozsahUtrat('rok', z), { od: '2026-01-01', do: '2026-11-27' });
  assert.deepEqual(rozsahUtrat('vlastni', { ...z, od: '2026-11-20', doDatum: '2026-11-01' }), { od: '2026-11-01', do: '2026-11-20' });
});

test('výdaje podle kategorií: převody a příjmy ne, trvalé z účtu výplaty jako jedna položka do dneška', () => {
  const U = utratyZaRozsah({ pohyby, trvale, od: '2026-11-01', doDatum: '2026-11-30', dnes: '2026-11-27', ucetVyplaty: 'b' });
  assert.deepEqual(U.polozky.map((p) => [p.nazev, p.castka]), [[TRVALE, 10000], ['Auto (tankování, servis)', 3500], ['Jídlo', 800], ['Ostatní', 500]]);
  assert.equal(U.celkem, 14800);
  assert.equal(U.pocet, 3);
  assert.equal(Math.round(U.polozky[0].podil * 1000), 676);
  // trvalá platba v budoucnu (16. 12.) se ještě nepočítá
  assert.equal(utratyZaRozsah({ pohyby: [], trvale, od: '2026-12-01', doDatum: '2026-12-31', dnes: '2026-12-10', ucetVyplaty: 'b' }).celkem, 0);
});

test('vybraná kategorie vrací její platby, nejnovější nahoře', () => {
  const U = utratyZaRozsah({ pohyby, trvale: null, od: '2026-10-01', doDatum: '2026-11-30', dnes: '2026-11-27', kategorie: 'Auto (tankování, servis)' });
  assert.deepEqual(U.platby.map((x) => x.popis), ['Servis', 'Benzín']);
  const T = utratyZaRozsah({ pohyby, trvale, od: '2026-09-01', doDatum: '2026-11-27', dnes: '2026-11-27', ucetVyplaty: 'b', kategorie: TRVALE });
  assert.deepEqual(T.platby.map((x) => x.datum), ['2026-11-16', '2026-10-16', '2026-09-16']);
});

test('přidání kategorie: před „Ostatní“, bez duplicit', () => {
  assert.deepEqual(pridejKategorii(['Jídlo', 'Ostatní'], '  Auto  '), ['Jídlo', 'Auto', 'Ostatní']);
  assert.deepEqual(pridejKategorii(['Jídlo'], 'Auto'), ['Jídlo', 'Auto']);
  assert.throws(() => pridejKategorii(['Jídlo'], 'jídlo'), /už v seznamu/);
  assert.throws(() => pridejKategorii(['Jídlo'], ' '), /Napiš/);
  assert.ok(KATEGORIE_VYCHOZI.some((k) => k.startsWith('Auto')));
  assert.equal(KATEGORIE_VYCHOZI.at(-1), 'Ostatní');
});
