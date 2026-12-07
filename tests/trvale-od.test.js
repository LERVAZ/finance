import { test } from 'node:test';
import assert from 'node:assert/strict';
import { souhrnObdobi } from '../js/vypocty/utraty.js';
import { vypoctiZustatky } from '../js/vypocty/zustatky.js';
import { nejblizsiPlatby } from '../js/vypocty/platby.js';
import { platiOd } from '../js/vypocty/obdobi.js';
import { navrhniTrvale, radkyKZapisu } from '../js/vypocty/import-banky.js';
import { TABULKY, VERZE_SCHEMATU } from '../js/schema.js';

// Smyšlená data, žádné skutečné částky.
const trvale = [
  { nazev: 'Nájem', den: 15, castka: 10000, typ: 'Výdaj', ucet_id: 'b', aktivni: true, od: '2026-11-20' },
  { nazev: 'Telefon', den: 25, castka: 500, typ: 'Výdaj', ucet_id: 'b', aktivni: true, od: '' }
];

test('platí od: prázdné = vždycky, jinak až od data', () => {
  assert.equal(platiOd({}, '2020-01-01'), true);
  assert.equal(platiOd({ od: '2026-11-20' }, '2026-11-19'), false);
  assert.equal(platiOd({ od: '2026-11-20' }, '2026-11-20'), true);
  assert.equal(TABULKY.trvale_platby.sloupce.some((s) => s[0] === 'od'), true);
  assert.equal(VERZE_SCHEMATU, 5);
});

test('trvalá platba se nepočítá do období před datem „platí od“', () => {
  const v = { vyplataDen: 10, dnes: '2026-12-20', trvale, pohyby: [], ucetVyplaty: 'b', vyplataOcekavana: 0 };
  const listopad = souhrnObdobi({ ...v, klic: '2026-11' });   // 10. 11. – 9. 12.: nájem 15. 11. ještě neplatí
  assert.deepEqual(listopad.trvale.map((t) => t.nazev), ['Telefon']);
  assert.equal(listopad.trvSoucet, 500);
  const prosinec = souhrnObdobi({ ...v, klic: '2026-12' });   // 10. 12. – 9. 1.: nájem 15. 12. už platí
  assert.deepEqual(prosinec.trvale.map((t) => t.nazev), ['Nájem', 'Telefon']);
});

test('zůstatek a nejbližší platby: trvalá platba až od data „platí od“', () => {
  const z = vypoctiZustatky({ ucty: [{ id: 'b', typ: 'bezny' }], cfg: {},
    stavy: [{ datum: '2026-11-01', ucet_id: 'b', zustatek: 20000, zdroj: 'ručně', zapsano: '2026-11-01 08:00:00' }],
    trvale, dnes: '2026-12-16' });
  // nájem jen 15. 12. (15. 11. ještě neplatil), telefon 25. 11.
  assert.equal(z.get('b').zustatek, 20000 - 10000 - 500);
  const n = nejblizsiPlatby({ dnes: '2026-11-10', vyplataDen: 10, trvale });
  assert.deepEqual(n.map((p) => p.nazev + ' ' + p.d), ['Telefon 2026-11-25']);
});

test('import: trvalá platba z návrhu platí od první platby ve výpisu', () => {
  const polozky = [
    { i: 0, datum: '2026-12-01', popis: 'Obědy', castka: 800, prichozi: false, typ: 'Výdaj', kategorie: 'Jídlo', duvod: '', trvalyPrikaz: 'Obědy', protistrana: '', protiucet: '', operace: '', vybrano: true },
    { i: 1, datum: '2026-11-01', popis: 'Obědy', castka: 800, prichozi: false, typ: 'Výdaj', kategorie: 'Jídlo', duvod: '', trvalyPrikaz: 'Obědy', protistrana: '', protiucet: '', operace: '', vybrano: true }
  ];
  const navrhyTrvalych = navrhniTrvale(polozky, []);
  assert.equal(navrhyTrvalych[0].od, '2026-11-01');
  navrhyTrvalych[0].vybrano = true;
  const R = radkyKZapisu({ navrh: { polozky, navrhyTrvalych }, ucetId: 'b', stavZBanky: false, exp: { zustatek: null }, cas: 'x' });
  assert.equal(R.trvale[0].od, '2026-11-01');
  assert.equal(R.pohyby.length, 0);
});

test('formulář trvalé platby: uloží „platí od“, nová má předvyplněný dnešek', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const modul = (await import('../js/moduly/trvale.js')).default;
  const s = new PametUloziste({ config: { moduly: ['utraty', 'trvale'], vyplata_den: 10 }, data: { pohyby: [], trvale_platby: [] } });
  const ui = { trvaleForm: 'nova' };
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-06', ui });
  const form = String(modul.zapis[0].render(ctx()));
  assert.match(form, /name="od" type="date" value="2026-12-06"/);
  await modul.akce['trvale.ulozit'](ctx(), null, { id: '', nazev: 'Nájem', castka: '9000', den: '15', typ: 'Výdaj', kategorie: 'Bydlení', ucet_id: '', na_ucet_id: '', aktivni: 'on', poznamka: '', od: '2026-12-06' });
  assert.equal(s.data.trvale_platby[0].od, '2026-12-06');
  await assert.rejects(modul.akce['trvale.ulozit'](ctx(), null, { id: '', nazev: 'X', castka: '1', den: '1', typ: 'Výdaj', kategorie: 'Bydlení', ucet_id: '', na_ucet_id: '', aktivni: 'on', poznamka: '', od: '6.12.' }), /Platí od/);
});

test('očekávaná výplata a výplatní den podle poslední zapsané výplaty, jinak z Nastavení', async () => {
  const { posledniVyplata } = await import('../js/vypocty/obdobi.js');
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const pohyby = [
    { datum: '2026-10-14', typ: 'Příjem', popis: 'Firma', castka: 30000, kategorie: 'Výplata' },
    { datum: '2026-11-13', typ: 'Příjem', popis: 'Firma', castka: 32500, kategorie: 'Výplata' },
    { datum: '2026-11-20', typ: 'Příjem', popis: 'Babička', castka: 1000, kategorie: 'Dar' },
    { datum: '2026-12-14', typ: 'Příjem', popis: 'Firma', castka: 33000, kategorie: 'Výplata' }
  ];
  assert.deepEqual(posledniVyplata(pohyby, 0, '2026-12-06'), { datum: '2026-11-13', castka: 32500, den: 13 });
  const s = new PametUloziste({ config: { moduly: ['utraty'], vyplata_den: 15, vyplata_castka: 28000 }, data: { pohyby: pohyby.slice(0, 3) } });
  const ctx = vytvorKontext({ store: s, dnes: '2026-12-06' });
  assert.equal(ctx.vyplataCastka(), 32500);
  // den výplaty: nejzazší den z Nastavení má přednost; bez něj den poslední výplaty
  assert.equal(ctx.vyplataDen(), 15);
  const bezDne = new PametUloziste({ config: { moduly: ['utraty'], vyplata_castka: 28000 }, data: { pohyby: pohyby.slice(0, 3) } });
  assert.equal(vytvorKontext({ store: bezDne, dnes: '2026-12-06' }).vyplataDen(), 13);
  // odhad v novém období (výplata 15. 12. ještě nepřišla) se počítá z poslední výplaty
  const dalsi = ctx.obdobi('2026-12');
  assert.equal(dalsi.odhad, true);
  assert.equal(dalsi.vyplataSoucet, 32500);
  // bez zapsané výplaty platí Nastavení
  const prazdny = vytvorKontext({ store: new PametUloziste({ config: { moduly: ['utraty'], vyplata_den: 15, vyplata_castka: 28000 }, data: { pohyby: [] } }), dnes: '2026-12-06' });
  assert.equal(prazdny.vyplataCastka(), 28000);
  assert.equal(prazdny.vyplataDen(), 15);
});
