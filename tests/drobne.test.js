import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zaokrouhleni, vypoctiDrobne, jeInvesticeDrobnych } from '../js/vypocty/drobne.js';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import { navrhImportu } from '../js/vypocty/import-banky.js';
import drobneModul from '../js/moduly/drobne.js';

// Smyšlená data, žádné skutečné částky.
test('zaokrouhlení nahoru na 20 Kč', () => {
  assert.equal(zaokrouhleni(147), 13);
  assert.equal(zaokrouhleni(160), 0);
  assert.equal(zaokrouhleni(0.5), 19.5);
  assert.equal(zaokrouhleni(99.9), 0.1);
  assert.equal(zaokrouhleni(-35), 5);
});

const cfg = { ucet_vyplaty: 'b', drobne: { od: '2026-12-01', ucet_id: 'b', investice_id: 'f' } };
const platby = (n, castka, od = 1) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, datum: '2026-12-' + String(od + Math.floor(i / 5)).padStart(2, '0'), zapsano: '2026-12-01T10:' + String(i).padStart(2, '0'), typ: 'Výdaj', castka, ucet_id: 'b', popis: 'Nákup' }));

test('střádá se do 300, pak 300 do fondu a zbytek dál', () => {
  // 25 plateb po 101 Kč → 25 × 19 = 475 → 1 převod, střádá se 175
  const v = vypoctiDrobne({ pohyby: platby(25, 101), historie: [{ investice_id: 'f', datum: '2026-12-01', hodnota: 1000 }], cfg, dnes: '2026-12-31' });
  assert.equal(v.odlozenoCelkem, 475);
  assert.equal(v.prevody.length, 1);
  assert.equal(v.nastradano, 175);
  assert.equal(v.hodnotaFondu, 1300);
});

test('nepočítá příjmy, převody, jiný účet, platby před zapnutím ani investici Drobných', () => {
  const pohyby = [
    { id: 'a', datum: '2026-12-02', typ: 'Výdaj', castka: 105, ucet_id: 'b', popis: 'Obchod' },
    { id: 'b', datum: '2026-11-30', typ: 'Výdaj', castka: 105, ucet_id: 'b', popis: 'Před zapnutím' },
    { id: 'c', datum: '2026-12-02', typ: 'Příjem', castka: 105, ucet_id: 'b' },
    { id: 'd', datum: '2026-12-02', typ: 'Na spořicí', castka: 105 },
    { id: 'e', datum: '2026-12-02', typ: 'Výdaj', castka: 105, ucet_id: 'jiny' },
    { id: 'g', datum: '2026-12-03', typ: 'Výdaj', castka: 299.73, ucet_id: 'b', popis: 'Fond XY Částka 0.27 CZK vrácena na účet' }
  ];
  const v = vypoctiDrobne({ pohyby, historie: [], cfg, dnes: '2026-12-31' });
  assert.deepEqual(v.drobne.map((d) => d.pohyb_id), ['a']);
  assert.equal(v.nastradano, 15);
  assert.ok(jeInvesticeDrobnych(pohyby[5]));
});

test('přepsaná částka fondu: převody se přičítají jen po jejím dni', () => {
  const v = vypoctiDrobne({ pohyby: platby(25, 101), cfg, dnes: '2026-12-31',
    historie: [{ investice_id: 'f', datum: '2026-12-01', hodnota: 1000 }, { investice_id: 'f', datum: '2026-12-20', hodnota: 1500 }] });
  assert.equal(v.hodnotaFondu, 1500);
});

function store() {
  return new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'drobne'], ucet_vyplaty: 'b', vyplata_den: 15 },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }], stavy: [{ id: 's', datum: '2026-12-01', ucet_id: 'b', zustatek: 10000 }],
      pohyby: [{ id: 'p1', datum: '2026-12-03', typ: 'Výdaj', castka: 147, ucet_id: 'b', popis: 'Obchod' },
        { id: 'p2', datum: '2026-12-11', typ: 'Výdaj', castka: 299.73, ucet_id: 'b', popis: 'Fond Částka 0.27 CZK vrácena na účet' }],
      investice: [], investice_historie: [] } });
}

test('nastavení modulu, odečet drobných z účtu a z útrat; investice z výpisu se nepočítá', async () => {
  const s = store();
  const ui = {};
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-11', ui });
  assert.equal(ctx().drobne(), null);
  await drobneModul.akce['drobne.nastavit'](ctx(), null, { investice_id: '', nazev: 'Fond', hodnota: '1 000', ucet_id: 'b', start: '0' }, { store: s });
  // platby zapsané před nastavením se nezaokrouhlují; tahle je zapsaná až po něm
  s.data.pohyby.push({ id: 'p3', datum: '2026-12-11', zapsano: '2999-01-01 00:00:00', typ: 'Výdaj', castka: 147, ucet_id: 'b', popis: 'Obchod 2' });
  assert.equal(s.data.investice.length, 1);
  assert.equal(s.data.investice_historie[0].hodnota, 1000);
  const c = ctx();
  const v = c.drobne();
  assert.equal(v.nastradano, 13);
  assert.equal(v.hodnotaFondu, 1000);
  // 10 000 − 147 − 147 − 13 (drobné jen z p3), investice 299,73 se neodečte
  assert.equal(c.zustatekUctu('b'), 9693);
  const C = c.obdobi(c.aktualniKlic);
  assert.equal(C.drobneSoucet, 13);
  assert.ok(C.kategorie.some((k) => k.nazev === 'Drobné do fondu' && k.castka === 13));
  assert.equal(C.vydaje, 307);
  await drobneModul.akce['drobne.hodnota'](c, null, { hodnota: '1200', datum: '2026-12-11' }, { store: s });
  assert.equal(ctx().drobne().hodnotaFondu, 1200);
});

test('import: platba ČSOB Drobné se při zapnutých Drobných nenabízí', () => {
  const exp = { radky: [{ datum: '2026-12-05', castka: -299.73, popis: 'Fond', operace: 'ČSOB Drobné', txId: 't1' },
    { datum: '2026-12-05', castka: -50, popis: 'Pekárna', operace: 'Transakce platební kartou', txId: 't2' }] };
  const n = navrhImportu({ exp, ucetId: 'b', cfg });
  assert.equal(n.polozky[0].vybrano, false);
  assert.match(n.polozky[0].duvod, /Drobné/);
  assert.equal(n.polozky[1].vybrano, true);
  const bez = navrhImportu({ exp, ucetId: 'b', cfg: {} });
  assert.equal(bez.polozky[0].vybrano, true);
});

test('Teď se střádá: počítá se od zadaného stavu', () => {
  const c2 = { ...cfg, drobne: { ...cfg.drobne, start: 290 } };
  const v = vypoctiDrobne({ pohyby: [{ id: 'a', datum: '2026-12-02', typ: 'Výdaj', castka: 105, ucet_id: 'b', popis: 'X' }], historie: [{ investice_id: 'f', datum: '2026-12-01', hodnota: 1000 }], cfg: c2, dnes: '2026-12-31' });
  assert.equal(v.prevody.length, 1);
  assert.equal(v.nastradano, 5);
  assert.equal(v.hodnotaFondu, 1300);
});

test('import: ručně zapsaný výdaj se pozná i při zaúčtování o 4 dny později, bere se nejbližší', () => {
  const pohyby = [{ id: 'm1', datum: '2026-12-01', typ: 'Výdaj', castka: 50, ucet_id: 'b' }, { id: 'm2', datum: '2026-12-04', typ: 'Výdaj', castka: 50, ucet_id: 'b' }];
  const exp = { radky: [{ datum: '2026-12-05', castka: -50, popis: 'Pekárna', txId: 'x1' }, { datum: '2026-12-05', castka: -50, popis: 'Pekárna', txId: 'x2' }, { datum: '2026-12-05', castka: -50, popis: 'Pekárna', txId: 'x3' }] };
  const n = navrhImportu({ exp, ucetId: 'b', pohyby, cfg: {} });
  assert.deepEqual(n.polozky.map((p) => p.vybrano), [false, false, true]);
});

test('platby zapsané před uložením nastavení se nezaokrouhlují (už jsou ve stavu ze Smartu)', () => {
  const c2 = { ...cfg, drobne: { ...cfg.drobne, od: '2026-12-12', nastaveno: '2026-12-12 10:00:00', start: 100 } };
  const pohyby = [
    { id: 'a', datum: '2026-12-12', zapsano: '2026-12-12 09:00:00', typ: 'Výdaj', castka: 105, ucet_id: 'b' },
    { id: 'b', datum: '2026-12-10', zapsano: '2026-12-12 11:00:00', typ: 'Výdaj', castka: 105, ucet_id: 'b' },
    { id: 'c', datum: '2026-12-12', zapsano: '2026-12-12 11:00:00', typ: 'Výdaj', castka: 105, ucet_id: 'b' }
  ];
  const v = vypoctiDrobne({ pohyby, historie: [], cfg: c2, dnes: '2026-12-31' });
  assert.deepEqual(v.drobne.map((d) => d.pohyb_id), ['c']);
  assert.equal(v.nastradano, 115);
});

test('seznam plateb: při stejném datu později zapsaná nahoře, bez času zápisu dole', async () => {
  const { novejsiNahore } = await import('../js/vypocty/utraty.js');
  const p = [
    { id: 'a', datum: '2026-12-10', zapsano: '2026-12-12 08:00:00' },
    { id: 'b', datum: '2026-12-10', zapsano: '' },
    { id: 'c', datum: '2026-12-10', zapsano: '2026-12-12 09:00:00' },
    { id: 'd', datum: '2026-12-11', zapsano: '2026-12-12 07:00:00' }
  ];
  assert.deepEqual([...p].sort(novejsiNahore).map((x) => x.id), ['d', 'c', 'a', 'b']);
});
