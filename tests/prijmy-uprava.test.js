import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jeVyplata } from '../js/vypocty/obdobi.js';
import { souhrnObdobi } from '../js/vypocty/utraty.js';
import { kategoriePrijmu, navrhImportu, radkyKZapisu } from '../js/vypocty/import-banky.js';
import { NOVA_KATEGORIE, KATEGORIE_PRIJMU_VYCHOZI, pridejKategorii } from '../js/texty.js';

// Smyšlená data, žádné skutečné částky.

test('výplata podle kategorie: kategorie rozhoduje před slovy a částkou', () => {
  assert.equal(jeVyplata({ typ: 'Příjem', datum: '2026-11-10', popis: 'Firma', castka: 100, kategorie: 'Výplata' }, 30000), true);
  assert.equal(jeVyplata({ typ: 'Příjem', datum: '2026-11-10', popis: 'Mzda', castka: 30000, kategorie: 'Dar' }, 30000), false);
  assert.equal(jeVyplata({ typ: 'Příjem', datum: '2026-11-10', popis: 'Mzda', castka: 30000 }, 30000), true);
});

test('souhrn období: výplata zvlášť, další příjmy podle kategorií, od všech příjmů se odečtou všechny výdaje', () => {
  const pohyby = [
    { datum: '2026-11-10', typ: 'Příjem', popis: 'Firma s.r.o.', castka: 30000, kategorie: 'Výplata' },
    { datum: '2026-11-12', typ: 'Příjem', popis: 'Babička', castka: 2000, kategorie: 'Dar' },
    { datum: '2026-11-14', typ: 'Příjem', popis: 'Bazar', castka: 500, kategorie: 'Prodej' },
    { datum: '2026-11-15', typ: 'Příjem', popis: 'Kamarád', castka: 300 },
    { datum: '2026-11-16', typ: 'Výdaj', popis: 'Granule', castka: 800, kategorie: 'Pes' }
  ];
  const s = souhrnObdobi({ klic: '2026-11', vyplataDen: 10, dnes: '2026-11-20', pohyby, vyplataOcekavana: 30000 });
  assert.equal(s.vyplataSoucet, 30000);
  assert.equal(s.jinePrijmy, 2800);
  assert.equal(s.prijmy, 32800);
  assert.deepEqual(s.prijmyKategorie, [{ nazev: 'Dar', castka: 2000 }, { nazev: 'Prodej', castka: 500 }, { nazev: 'Ostatní příjmy', castka: 300 }]);
  assert.equal(s.zbyva, 32800 - 800);
});

test('nová kategorie se přidá před „Ostatní“ i před „Ostatní příjmy“', () => {
  assert.deepEqual(pridejKategorii(['Jídlo', 'Ostatní'], 'Pes'), ['Jídlo', 'Pes', 'Ostatní']);
  const p = pridejKategorii(KATEGORIE_PRIJMU_VYCHOZI, 'Nájem od podnájemníka');
  assert.equal(p[p.length - 1], 'Ostatní příjmy');
  assert.equal(p[p.length - 2], 'Nájem od podnájemníka');
});

test('import: kategorie příjmu – dřív zapsaný stejný popis, výplata podle částky, jinak Ostatní příjmy', () => {
  const pohyby = [{ id: 'x', typ: 'Příjem', popis: 'Babička', kategorie: 'Dar', datum: '2026-10-01', castka: 1000 }];
  const cfg = { vyplata_castka: 30000 };
  assert.equal(kategoriePrijmu({ popis: 'BABIČKA', castka: 700 }, pohyby, cfg, KATEGORIE_PRIJMU_VYCHOZI), 'Dar');
  assert.equal(kategoriePrijmu({ popis: 'Firma s.r.o.', castka: 29000 }, pohyby, cfg, KATEGORIE_PRIJMU_VYCHOZI), 'Výplata');
  assert.equal(kategoriePrijmu({ popis: 'Firma s.r.o.', protistrana: 'MZDA 11/2026', castka: 100 }, [], {}, KATEGORIE_PRIJMU_VYCHOZI), 'Výplata');
  assert.equal(kategoriePrijmu({ popis: 'Kamarád', castka: 300 }, pohyby, cfg, KATEGORIE_PRIJMU_VYCHOZI), 'Ostatní příjmy');

  const exp = { radky: [
    { datum: '2026-11-10', popis: 'Firma s.r.o.', castka: 29000, txId: 'a' },
    { datum: '2026-11-12', popis: 'Kamarád', castka: 300, txId: 'b' },
    { datum: '2026-11-13', popis: 'Obchod', castka: -100, txId: 'c', kategorieBanky: '' }
  ], zustatek: null };
  const navrh = navrhImportu({ exp, ucetId: 'u', cfg, kategoriePrijmu: KATEGORIE_PRIJMU_VYCHOZI });
  assert.deepEqual(navrh.polozky.map((p) => p.kategorie), ['Výplata', 'Ostatní příjmy', 'Ostatní']);
  navrh.polozky[1].kategorie = 'Dar';
  const { pohyby: zapis } = radkyKZapisu({ navrh, ucetId: 'u', stavZBanky: false, exp, cas: '2026-11-20 10:00:00' });
  assert.deepEqual(zapis.map((p) => [p.popis, p.kategorie]), [['Obchod', 'Ostatní'], ['Kamarád', 'Dar'], ['Firma s.r.o.', 'Výplata']]);
});

async function aplikace() {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const utraty = (await import('../js/moduly/utraty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['utraty'], vyplata_den: 10 },
    data: { pohyby: [
      { id: 'p1', datum: '2026-11-12', typ: 'Výdaj', popis: 'Granule', castka: 800, kategorie: 'Ostatní', zdroj: 'banka' },
      { id: 'p2', datum: '2026-11-13', typ: 'Příjem', popis: 'Babička', castka: 2000, kategorie: '' }
    ] } });
  const ui = {};
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-11-20', ui, potvrd: () => true, prejdi: (tab) => { ui.tab = tab; } });
  return { s, ui, ctx, akce: utraty.akce };
}

test('úprava platby: změna kategorie na novou („Pes“), ostatní údaje zůstanou', async () => {
  const { s, ui, ctx, akce } = await aplikace();
  ui.tab = 'utraty';
  akce['utraty.upravit'](ctx(), { dataset: { id: 'p1' } });
  assert.deepEqual(ui.uprava, { id: 'p1', zpet: 'utraty' });
  await akce['utraty.ulozitUpravu'](ctx(), null, { id: 'p1', typ: 'Výdaj', popis: 'Granule', castka: '800', kategorie: NOVA_KATEGORIE, nova_kategorie: ' Pes ', datum: '2026-11-12' });
  const p = s.data.pohyby.find((x) => x.id === 'p1');
  assert.equal(p.kategorie, 'Pes');
  assert.equal(p.castka, 800);
  assert.equal(p.zdroj, 'banka');
  assert.ok(s.config.kategorie.includes('Pes'));
  assert.equal(ui.uprava, null);
  assert.equal(ui.tab, 'utraty');
  // druhá platba do stejné nové kategorie napsané jinak velkými písmeny kategorii nezdvojí
  await akce['utraty.ulozitUpravu'](ctx(), null, { id: 'p1', typ: 'Výdaj', popis: 'Granule', castka: '800', kategorie: NOVA_KATEGORIE, nova_kategorie: 'pes', datum: '2026-11-12' });
  assert.equal(s.config.kategorie.filter((k) => k === 'Pes').length, 1);
});

test('úprava příjmu: označit jako výplatu a jako jiný příjem s novou kategorií', async () => {
  const { s, ctx, akce } = await aplikace();
  await akce['utraty.ulozitUpravu'](ctx(), null, { id: 'p2', typ: 'Příjem', popis: 'Babička', castka: '2000', kategorie: NOVA_KATEGORIE, nova_kategorie: 'Kapesné', datum: '2026-11-13' });
  assert.equal(s.data.pohyby.find((x) => x.id === 'p2').kategorie, 'Kapesné');
  assert.ok(s.config.kategorie_prijmu.includes('Kapesné'));
  assert.ok(!(s.config.kategorie || []).includes('Kapesné'));
  const o = ctx().obdobi(ctx().aktualniKlic);
  assert.equal(o.jinePrijmy, 2000);
  await akce['utraty.ulozitUpravu'](ctx(), null, { id: 'p2', typ: 'Příjem', popis: 'Babička', castka: '2000', kategorie: 'Výplata', datum: '2026-11-13' });
  assert.equal(ctx().obdobi(ctx().aktualniKlic).vyplataSoucet, 2000);
});

test('smazání platby z úpravy a zrušení dotazu', async () => {
  const { s, ui, ctx, akce } = await aplikace();
  ui.uprava = { id: 'p1', zpet: 'utraty' };
  const c = await (await import('../js/kontext.js')).vytvorKontext({ store: s, dnes: '2026-11-20', ui, potvrd: () => false });
  assert.equal(await akce['utraty.smazat'](c, { dataset: { id: 'p1' } }), false);
  assert.equal(s.data.pohyby.length, 2);
  await akce['utraty.smazat'](ctx(), { dataset: { id: 'p1' } });
  assert.equal(s.data.pohyby.length, 1);
  assert.equal(ui.uprava, null);
});

test('trvalý příjem: počítá se do dalších příjmů celý za období, přišlo / čeká; zapsaný pohyb se nezdvojí', () => {
  const trvale = [
    { nazev: 'Od babičky', den: 20, castka: 1000, typ: 'Příjem', kategorie: 'Dar', ucet_id: 'b', aktivni: true },
    { nazev: 'Podnájem', den: 5, castka: 3000, typ: 'Příjem', ucet_id: 'b', aktivni: true },
    { nazev: 'Výplata', den: 10, castka: 30000, typ: 'Příjem', ucet_id: 'b', aktivni: true },
    { nazev: 'Nájem', den: 15, castka: 10000, typ: 'Výdaj', ucet_id: 'b', aktivni: true }
  ];
  const pohyby = [{ datum: '2026-11-10', typ: 'Příjem', popis: 'Firma', castka: 30000, kategorie: 'Výplata', ucet_id: 'b' }];
  const v = { klic: '2026-11', vyplataDen: 10, dnes: '2026-11-25', trvale, pohyby, ucetVyplaty: 'b', vyplataOcekavana: 30000 };
  const s = souhrnObdobi(v);
  assert.equal(s.vyplataSoucet, 30000);
  assert.equal(s.jinePrijmy, 4000);
  assert.equal(s.prijmy, 34000);
  assert.equal(s.zbyva, 34000 - 10000);
  assert.deepEqual(s.trvalePrijmy.map((t) => [t.nazev, t.datum, t.prislo, t.kategorie]),
    [['Od babičky', '2026-11-20', true, 'Dar'], ['Podnájem', '2026-12-05', false, 'Ostatní příjmy']]);
  assert.deepEqual(s.prijmyKategorie, [{ nazev: 'Ostatní příjmy', castka: 3000 }, { nazev: 'Dar', castka: 1000 }]);
  // stejný příjem zapsaný ručně (nebo z banky) o den později: počítá se jen jednou
  const s2 = souhrnObdobi({ ...v, pohyby: [...pohyby, { datum: '2026-11-21', typ: 'Příjem', popis: 'Babička', castka: 1000, kategorie: 'Dar', ucet_id: 'b' }] });
  assert.equal(s2.jinePrijmy, 4000);
  assert.equal(s2.trvalePrijmy.find((t) => t.nazev === 'Od babičky').zapsano, true);
});

test('trvalá platba typu Příjem: druh příjmu, i nový', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const trvale = (await import('../js/moduly/trvale.js')).default;
  const s = new PametUloziste({ config: { moduly: ['utraty', 'trvale'], vyplata_den: 10 }, data: { pohyby: [], trvale_platby: [] } });
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-11-20', ui: {} });
  await trvale.akce['trvale.ulozit'](ctx(), null, { id: '', nazev: 'Od babičky', castka: '1000', den: '20', typ: 'Příjem', kategorie: NOVA_KATEGORIE, nova_kategorie: 'Kapesné', ucet_id: '', na_ucet_id: '', aktivni: 'on', poznamka: '' });
  assert.equal(s.data.trvale_platby[0].kategorie, 'Kapesné');
  assert.ok(s.config.kategorie_prijmu.includes('Kapesné'));
  await trvale.akce['trvale.ulozit'](ctx(), null, { id: '', nazev: 'Nájem', castka: '9000', den: '15', typ: 'Výdaj', kategorie: 'Bydlení', ucet_id: '', na_ucet_id: '', aktivni: 'on', poznamka: '' });
  assert.equal(s.data.trvale_platby[1].kategorie, 'Bydlení');
  assert.equal(ctx().obdobi(ctx().aktualniKlic).jinePrijmy, 1000);
});
