import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vypoctiZustatky, kotva, vynosyDluhopisu, zmenyPohybu } from '../js/vypocty/zustatky.js';

// smyšlená data: běžný účet výplaty (b), spořicí (s), druhá banka (r)
const ucty = [{ id: 'b' }, { id: 's' }, { id: 'r' }];
const cfg = { ucet_vyplaty: 'b', ucet_sporici: 's' };
const stavy = [
  { datum: '2026-11-20', ucet_id: 'b', zustatek: 30000, zdroj: 'ručně', zapsano: '2026-11-20 08:00:00' },
  { datum: '2026-11-20', ucet_id: 's', zustatek: 80000, zdroj: 'ručně', zapsano: '2026-11-20 08:00:00' },
  { datum: '2026-11-20', ucet_id: 'r', zustatek: 5000, zdroj: 'ručně', zapsano: '2026-11-20 08:00:00' },
  { datum: '2026-11-21', ucet_id: 's', zustatek: 999999, zdroj: 'pohyb' } // starší automatický stav → není kotva
];
const trvale = [
  { nazev: 'Nájem', den: 21, castka: 12000, typ: 'Výdaj', ucet_id: 'b' },
  { nazev: 'Na druhý účet', den: 21, castka: 18000, typ: 'Převod', ucet_id: 'b', na_ucet_id: 'r' },
  { nazev: 'Hypotéka', den: 22, castka: 14000, typ: 'Výdaj', ucet_id: 'r' },
  { nazev: 'Stavební spoření', den: 22, castka: 7000, typ: 'Investice', ucet_id: 'r' },
  { nazev: 'Stará', den: 23, castka: 100, typ: 'Výdaj', ucet_id: 'b', aktivni: false },
  { nazev: 'Bez dne', castka: 500, typ: 'Výdaj', ucet_id: 'b' }
];
const dluhopisy = [{ id: 'd', nazev: 'Dluhopis X', vynos_mesicne: 6000, prvni_vynos: '2026-01-15', splatnost: '2030-01-15', ucet_id: 'r' }];

test('kotva: poslední stav zadaný člověkem, ne automatický ze starší verze', () => {
  assert.equal(kotva(stavy, 's').zustatek, 80000);
  assert.equal(kotva(stavy, 'b', '2026-11-19'), null);
});

test('druhý účet: zadaný zůstatek + převod z běžného − hypotéka − stavební spoření + výnos', () => {
  const z = vypoctiZustatky({ ucty, stavy, trvale, dluhopisy, cfg, dnes: '2026-12-16' });
  // 5000 + 18000 − 14000 − 7000 (11/21–22) + 6000 (výnos 15. 12.) = 8000
  assert.equal(z.get('r').zustatek, 8000);
  assert.deepEqual(z.get('r').zmeny.map((x) => x.popis), ['Na druhý účet', 'Hypotéka', 'Stavební spoření', 'Výnos Dluhopis X (plán)']);
});

test('výdaj z běžného, co jde do mínusu, se dorovná ze spořicího', () => {
  const pohyby = [
    { datum: '2026-11-22', typ: 'Výdaj', castka: 2500, popis: 'Nákup' },
    { datum: '2026-11-23', typ: 'Na spořicí', castka: 1000, ucet_id: 's' }
  ];
  const z = vypoctiZustatky({ ucty, stavy, pohyby, trvale, cfg, dnes: '2026-11-24' });
  // běžný: 30000 − 12000 − 18000 = 0 (21. 11.), − 2500 → −2500 → dorovnáno 2500 → 0; 23. 11. − 1000 → dorovnáno 1000
  assert.equal(z.get('b').zustatek, 0);
  assert.equal(z.get('b').dorovnano, 3500);
  // spořicí: 80000 − 2500 + 1000 − 1000 = 77500
  assert.equal(z.get('s').zustatek, 77500);
});

test('výplata a pohyby v den kotvy: jen zapsané po zadání stavu', () => {
  const pohyby = [
    { datum: '2026-11-20', typ: 'Výdaj', castka: 100, popis: 'před stavem', zapsano: '2026-11-20 07:00:00' },
    { datum: '2026-11-20', typ: 'Výdaj', castka: 200, popis: 'po stavu', zapsano: '2026-11-20 09:00:00' },
    { datum: '2026-11-20', typ: 'Výdaj', castka: 400, popis: 'starý zápis bez času' },
    { datum: '2026-11-19', typ: 'Výdaj', castka: 800, popis: 'před kotvou' },
    { datum: '2026-11-20', typ: 'Příjem', castka: 1000, ucet_id: 'r', popis: 'na jiný účet', zapsano: '2026-11-20 10:00:00' }
  ];
  const z = vypoctiZustatky({ ucty, stavy, pohyby, cfg, dnes: '2026-11-20' });
  assert.equal(z.get('b').zustatek, 29800);
  assert.equal(z.get('r').zustatek, 6000);
});

test('účet bez zadaného stavu se nepočítá; budoucí platby ještě ne', () => {
  const z = vypoctiZustatky({ ucty: [...ucty, { id: 'x' }], stavy, trvale, cfg, dnes: '2026-11-20' });
  assert.equal(z.get('x').zustatek, null);
  assert.equal(z.get('b').zustatek, 30000);
});

test('výnos dluhopisu: zapsaný má přednost před plánem, plán jen do splatnosti', () => {
  const v = vynosyDluhopisu({ dluhopisy, vynosy: [{ dluhopis_id: 'd', datum: '2026-12-16', castka: 5900 }], od: '2026-11-20', doDatum: '2027-01-31' });
  assert.deepEqual(v.map((x) => [x.datum, x.castka]), [['2026-12-16', 5900], ['2027-01-15', 6000]]);
  // výnos vedený jako trvalá platba (příjem) se nepočítá dvakrát
  assert.equal(vynosyDluhopisu({ dluhopisy, trvale: [{ typ: 'Příjem', nazev: 'Výnos dluhopis x', castka: 6000, ucet_id: 'r' }], od: '2026-11-20', doDatum: '2027-01-31' }).length, 0);
});

test('změny pohybů podle typu (i starší typy)', () => {
  assert.deepEqual(zmenyPohybu({ typ: 'Ze spořicího', castka: 300 }, cfg), [{ ucet_id: 's', castka: -300 }]);
  assert.deepEqual(zmenyPohybu({ typ: 'Převod ze spořicího', castka: 300, ucet_id: 's' }, cfg), [{ ucet_id: 's', castka: -300 }, { ucet_id: 'b', castka: 300 }]);
  assert.deepEqual(zmenyPohybu({ typ: 'Výdaj', castka: 300, ucet_id: 'r' }, cfg), [{ ucet_id: 'r', castka: -300 }]);
});

test('aplikace: zápis výdaje sníží zůstatek, mínus dorovná spořicí, stav se nezapisuje', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const utraty = (await import('../js/moduly/utraty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'], ucet_vyplaty: 'b', ucet_sporici: 's', vyplata_den: 15 },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
      stavy: [{ datum: '2026-11-20', ucet_id: 'b', zustatek: 1000, zdroj: 'ručně', zapsano: '2026-11-20 08:00:00' },
        { datum: '2026-11-20', ucet_id: 's', zustatek: 50000, zdroj: 'ručně', zapsano: '2026-11-20 08:00:00' }],
      pohyby: [], trvale_platby: [] } });
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-11-25' });
  await utraty.akce['utraty.pridat'](ctx(), null, { typ: 'Výdaj', popis: 'Lednička', castka: '3 000', kategorie: 'Domácnost', datum: '2026-11-24', ucet_id: 'b' });
  await utraty.akce['utraty.pridat'](ctx(), null, { typ: 'Na spořicí', popis: '', castka: '500', kategorie: '', datum: '2026-11-25', ucet_id: 's' });
  assert.equal(s.data.stavy.length, 2);
  assert.ok(s.data.pohyby.every((p) => p.zapsano));
  const u = Object.fromEntries(ctx().uctyPrehled().map((x) => [x.id, x.zustatek]));
  // běžný 1000 − 3000 → dorovnáno 2000 → 0; převod 500 na spořicí → −500 → dorovnáno 500 → 0
  assert.deepEqual(u, { b: 0, s: 50000 - 2000 + 500 - 500 });
  const C = ctx().obdobi(ctx().aktualniKlic);
  // přibylo se počítá jen z pohybů období; stav zadaný až uprostřed prvního období (1000) se nezná → běžný od 0
  assert.equal(C.dorovnano, 3500);
  assert.equal(C.naSporiciZObdobi, 500 - 3500);
});

test('výplata vedená jako trvalá platba se nepřičte (počítá se ze zapsané výplaty)', () => {
  const z = vypoctiZustatky({ ucty, stavy, cfg: { ...cfg, vyplata_castka: 40000 },
    trvale: [{ nazev: 'Výplata', den: 21, castka: 40000, typ: 'Příjem', ucet_id: 'b' }, { nazev: 'Nájemné od podnájemníka', den: 21, castka: 3000, typ: 'Příjem', ucet_id: 'b' }],
    pohyby: [{ datum: '2026-11-21', typ: 'Příjem', castka: 40000, popis: 'Výplata' }], dnes: '2026-11-22' });
  assert.equal(z.get('b').zustatek, 30000 + 40000 + 3000);
});

test('stav spořicího zadaný po platbě týž den: dorovnání se od spořicího znovu neodečte', () => {
  const z = vypoctiZustatky({ ucty: [{ id: 'b' }, { id: 's' }], cfg: { ucet_vyplaty: 'b', ucet_sporici: 's' }, dnes: '2026-11-30',
    stavy: [{ datum: '2026-11-10', ucet_id: 'b', zustatek: 400, zapsano: '2026-11-10 08:00:00' },
      { datum: '2026-11-10', ucet_id: 's', zustatek: 60000, zapsano: '2026-11-10 08:00:00' },
      { datum: '2026-11-27', ucet_id: 's', zustatek: 58400, zapsano: '2026-11-27 10:05:00' }],
    pohyby: [{ datum: '2026-11-27', typ: 'Výdaj', castka: 2000, zapsano: '2026-11-27 10:00:00' },
      { datum: '2026-11-30', typ: 'Výdaj', castka: 3000, zapsano: '2026-11-30 09:00:00' }] });
  assert.equal(z.get('b').zustatek, 0);
  assert.equal(z.get('b').dorovnano, 1600 + 3000);
  assert.equal(z.get('s').zustatek, 58400 - 3000);
});

test('na spořicí přibylo = převody − platby − dorovnání z pohybů období, nezmění se po zadání nového stavu', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'], ucet_vyplaty: 'b', ucet_sporici: 's', vyplata_den: 15, vyplata_castka: 10000 },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
      stavy: [{ datum: '2026-11-10', ucet_id: 'b', zustatek: 0, zdroj: 'ručně', zapsano: '2026-11-10 08:00:00' },
        { datum: '2026-11-10', ucet_id: 's', zustatek: 50000, zdroj: 'ručně', zapsano: '2026-11-10 08:00:00' }],
      pohyby: [{ id: '1', datum: '2026-11-15', typ: 'Příjem', castka: 10000, popis: 'Výplata', zapsano: '2026-11-15 08:00:00' },
        { id: '2', datum: '2026-11-15', typ: 'Na spořicí', castka: 10000, zapsano: '2026-11-15 08:01:00' },
        { id: '3', datum: '2026-11-27', typ: 'Výdaj', castka: 2000, kategorie: 'Jídlo', zapsano: '2026-11-27 10:00:00' }],
      trvale_platby: [{ id: 't1', nazev: 'Nájem', den: 20, castka: 6000, typ: 'Výdaj', ucet_id: 'b' },
        { id: 't2', nazev: 'Voda', den: 10, castka: 1800, typ: 'Výdaj', ucet_id: 'b' }] } });
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-01' });
  let C = ctx().obdobi(ctx().aktualniKlic);
  assert.equal(C.zbyvaPoVsech, 10000 - 6000 - 1800);
  assert.equal(C.zbyva, 10000 - 6000 - 1800 - 2000);
  // spořicí 50000 → +10000 → −6000 a −2000 dorovnání = 52000; voda (10. 12.) ještě čeká
  assert.equal(C.naSporiciZObdobi, 2000);
  assert.equal(C.naSporiciZObdobi, C.zbyva + C.trvCeka);
  // nové stavy podle banky: dorovnání před nimi z výpočtu zmizí, přibylo zůstane
  s.data.stavy.push({ datum: '2026-12-01', ucet_id: 'b', zustatek: 0, zdroj: 'ručně', zapsano: '2026-12-01 11:41:00' },
    { datum: '2026-12-01', ucet_id: 's', zustatek: 52000, zdroj: 'ručně', zapsano: '2026-12-01 11:41:00' });
  C = ctx().obdobi(ctx().aktualniKlic);
  assert.equal(C.naSporiciZObdobi, 2000);
});
