import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prectiExportBanky, navrhImportu, radkyKZapisu, kategorieZBanky, rozdelCsv } from '../js/vypocty/import-banky.js';
import { KATEGORIE_VYCHOZI } from '../js/texty.js';

// Smyšlený export ve formátu ČSOB (žádná skutečná data).
const HL = 'číslo účtu;datum zaúčtování;částka;měna;zůstatek;číslo protiúčtu;kód banky protiúčtu;jméno protistrany;adresa protistrany;konstantní symbol;variabilní symbol;specifický symbol;označení operace;název trvalého příkazu;vlastní poznámka;zpráva;kategorie;původní transakce;kurz;E2E identifikace;reference plátce;původní plátce;konečný příjemce;ID transakce';
const r = (d, c, z, { pu = '', kod = '', jm = '', op = 'Transakce platební kartou', tp = '', zp = '', kat = 'Odchozí nezatříděná', id }) =>
  ['111/0300', d, c, 'CZK', z, pu, kod, jm, '', '', '', '', op, tp, '', zp, kat, '', '', '', '', '', '', id].join(';');
const CSV = '﻿Pohyby na účtu 111/0300 dne 06.12.2026 10:00:00.\r\n\r\n' + HL + '\r\n' + [
  r('05.12.2026', '-250,50', '4 749,50', { zp: 'Částka: 250,50 CZK 04.12.2026, Místo: PEKARNA U ROHU, Mesto', kat: 'Potraviny', id: 't7' }),
  r('03.12.2026', '-1 000,00', '5000,00', { pu: '222', kod: '0300', jm: 'Já spořicí', op: 'Bezhotovostní převod EB', kat: 'Spoření a investice', id: 't6' }),
  r('01.12.2026', '-800,00', '6000,00', { op: 'Trvalý příkaz elektronicky 48', tp: 'Obědy', id: 't5' }),
  r('20.11.2026', '-1 200,00', '6800,00', { pu: '333', kod: '0100', jm: 'Nájem s.r.o.', op: 'Odchozí úhrada', id: 't4' }),
  r('15.11.2026', '-399,00', '8000,00', { jm: 'MOBIL OPERATOR', op: 'Inkaso', zp: 'INKASO VYUCTOVANI', kat: 'TV, internet, telefon', id: 't3' }),
  r('10.11.2026', '-500,00', '8399,00', { zp: 'Částka: 500,00 CZK, Místo: BENZINA', kat: 'Tankování', id: 't2' }),
  r('07.11.2026', '"8 899,00"', '8899,00', { pu: '444', kod: '0600', jm: 'ZAMESTNAVATEL', op: 'Příchozí úhrada', kat: 'Příjem', id: 't1' })
].join('\r\n') + '\r\n';

test('čtení exportu ČSOB: datum, částky s mezerou a čárkou, popis, zůstatek', () => {
  const e = prectiExportBanky(CSV);
  assert.equal(e.banka, 'ČSOB');
  assert.equal(e.cisloUctu, '111/0300');
  assert.equal(e.radky.length, 7);
  assert.equal(e.od, '2026-11-07');
  assert.equal(e.do, '2026-12-05');
  assert.equal(e.zustatek, 4749.5);
  assert.equal(e.zustatekDatum, '2026-12-05');
  assert.equal(e.radky[0].castka, -250.5);
  assert.equal(e.radky[0].popis, 'PEKARNA U ROHU, Mesto');
  assert.equal(e.radky[2].popis, 'Obědy');
  assert.equal(e.radky[6].castka, 8899);
  assert.equal(e.radky[1].protiucet, '222/0300');
});

test('neznámý soubor a cizí měna: srozumitelná chyba', () => {
  assert.throws(() => prectiExportBanky('a;b;c\n1;2;3'), /neumím přečíst/);
  assert.throws(() => prectiExportBanky(HL + '\n' + r('01.12.2026', '-5', '0', { id: 'x' }).replace(';CZK;', ';EUR;')), /jiné měně/);
  assert.deepEqual(rozdelCsv('a;"b;""c"""\n'), [['a', 'b;"c"']]);
});

test('kategorie banky → kategorie aplikace', () => {
  assert.equal(kategorieZBanky('Potraviny', KATEGORIE_VYCHOZI), 'Jídlo');
  assert.equal(kategorieZBanky('Tankování', KATEGORIE_VYCHOZI), 'Auto (tankování, servis)');
  assert.equal(kategorieZBanky('TV, internet, telefon', KATEGORIE_VYCHOZI), 'Telefon a internet');
  assert.equal(kategorieZBanky('Odchozí nezatříděná', KATEGORIE_VYCHOZI), 'Ostatní');
  assert.equal(kategorieZBanky('Tankování', ['Jídlo', 'Auto', 'Ostatní']), 'Auto');
});

test('nový uživatel: vše vybrané, návrh trvalých z trvalého příkazu a inkasa', () => {
  const e = prectiExportBanky(CSV);
  const n = navrhImportu({ exp: e, ucetId: '', kategorie: KATEGORIE_VYCHOZI });
  assert.ok(n.polozky.every((p) => p.vybrano));
  assert.equal(n.polozky[6].typ, 'Příjem');
  assert.equal(n.polozky[0].kategorie, 'Jídlo');
  assert.deepEqual(n.navrhyTrvalych.map((t) => [t.nazev, t.castka, t.den]), [['Obědy', 800, 1], ['MOBIL OPERATOR', 399, 15]]);
  // přijatý návrh trvalé: jeho platba se nezapíše, uloží se trvalá a stav
  n.navrhyTrvalych[0].vybrano = true;
  const R = radkyKZapisu({ navrh: n, ucetId: 'u1', stavZBanky: true, exp: e, cas: '2026-12-06 10:00:00' });
  assert.equal(R.pohyby.length, 6);
  assert.ok(!R.pohyby.some((p) => p.popis === 'Obědy'));
  assert.equal(R.pohyby[0].datum, '2026-11-07'); // nejstarší první
  assert.ok(R.pohyby.every((p) => p.zdroj === 'banka' && p.banka_tx_id && p.ucet_id === 'u1'));
  assert.deepEqual(R.trvale.map((t) => [t.nazev, t.den, t.castka, t.ucet_id]), [['Obědy', 1, 800, 'u1']]);
  assert.deepEqual(R.stav, { datum: '2026-12-05', ucet_id: 'u1', zustatek: 4749.5, zdroj: 'import banky' });
});

test('stávající uživatel: duplicity, ručně zapsané, trvalé a převod na spořicí', () => {
  const e = prectiExportBanky(CSV);
  const n = navrhImportu({ exp: e, ucetId: 'b', kategorie: KATEGORIE_VYCHOZI,
    cfg: { ucet_vyplaty: 'b', ucet_sporici: 's' },
    ucty: [{ id: 'b', nazev: 'Běžný', napojeni: 'csv:111/0300' }, { id: 's', nazev: 'Spořicí', napojeni: 'csv:000222/0300' }],
    pohyby: [{ id: 'p1', datum: '2026-11-10', castka: 500, typ: 'Výdaj', ucet_id: 'b' }, { id: 'p2', datum: '2026-11-07', castka: 8899, typ: 'Příjem', banka_tx_id: 't1' }],
    trvale: [{ nazev: 'Nájem', den: 21, castka: 1200, typ: 'Výdaj', ucet_id: 'b' }] });
  const d = Object.fromEntries(n.polozky.map((p) => [p.txId, [p.vybrano, p.typ, p.duvod]]));
  assert.deepEqual(d.t1, [false, 'Příjem', 'už naimportováno']);
  assert.deepEqual(d.t2, [false, 'Výdaj', 'už zapsané ručně']);
  assert.deepEqual(d.t4, [false, 'Výdaj', 'trvalá platba „Nájem“ (počítá se sama)']);
  assert.deepEqual(d.t6, [true, 'Na spořicí', 'převod na spořicí']);
  assert.equal(n.polozky.find((p) => p.txId === 't6').ucetCil, 's');
  const R = radkyKZapisu({ navrh: n, ucetId: 'b', stavZBanky: false, exp: e, cas: 'x' });
  assert.equal(R.stav, null);
  assert.deepEqual(R.pohyby.map((p) => p.banka_tx_id).sort(), ['t3', 't5', 't6', 't7']);
  assert.equal(R.pohyby.find((p) => p.banka_tx_id === 't6').ucet_id, 's');
});

test('aplikace: nahrání souboru, nový účet, uložení – zůstatek sedí s bankou', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const utraty = (await import('../js/moduly/utraty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'] }, data: { ucty: [], stavy: [], pohyby: [], trvale_platby: [] } });
  const ui = {};
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-06', ui });
  await utraty.akce['ib.soubor'](ctx(), { files: [new File([CSV], 'export.csv')] });
  assert.equal(ui.ib.ucet, 'novy');
  assert.equal(ui.ib.novy.banka, 'ČSOB');
  assert.equal(s.data.pohyby.length, 0); // nahrání samo nic nezapisuje
  await utraty.akce['ib.ulozit'](ctx(), null, {});
  assert.equal(s.data.ucty.length, 1);
  assert.equal(s.data.ucty[0].napojeni, 'csv:111/0300');
  assert.equal(s.config.ucet_vyplaty, s.data.ucty[0].id);
  assert.equal(s.data.pohyby.length, 7);
  assert.equal(s.data.stavy.length, 1);
  assert.equal(ctx().zustatekUctu(s.data.ucty[0].id), 4749.5);
  assert.equal(ui.ib, null);
  // stejný soubor podruhé: všechno je už naimportované
  await utraty.akce['ib.soubor'](ctx(), { files: [new File([CSV], 'export.csv')] });
  assert.equal(ui.ib.ucet, s.data.ucty[0].id);
  assert.ok(ui.ib.navrh.polozky.every((p) => !p.vybrano && p.duvod === 'už naimportováno'));
});

test('smazání účtu i s daty: platby, stavy, trvalé, nastavení; pak jde import znovu', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const utraty = (await import('../js/moduly/utraty.js')).default;
  const ucty = (await import('../js/moduly/ucty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'] },
    data: { ucty: [{ id: 'jiny', banka: 'Jiná', nazev: 'Jiný', typ: 'bezny', aktivni: true }], stavy: [{ id: 's0', datum: '2026-11-01', ucet_id: 'jiny', zustatek: 5 }],
      pohyby: [{ id: 'rucni', datum: '2026-11-02', castka: 100, typ: 'Výdaj', ucet_id: '' }], trvale_platby: [] } });
  const ui = {};
  const dotazy = [];
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-06', ui, potvrd: (t) => { dotazy.push(t); return true; } });
  await utraty.akce['ib.soubor'](ctx(), { files: [new File([CSV], 'export.csv')] });
  assert.equal(ui.ib.ucet, ''); // jiný účet už existuje → musí se vybrat
  utraty.akce['ib.ucet'](ctx(), { value: 'novy' });
  ui.ib.navrh.navrhyTrvalych[0].vybrano = true;
  await utraty.akce['ib.ulozit'](ctx(), null, {});
  const id = s.config.ucet_vyplaty;
  assert.equal(s.data.trvale_platby.length, 1);
  dotazy.length = 0;
  await ucty.akce['ucty.smazatVse'](ctx(), { dataset: { id } });
  assert.match(dotazy[0], /6 plateb[\s\S]*1 zadaný stav[\s\S]*1 trvalá platba/);
  assert.match(dotazy[1], /1 platba zapsaná bez vybraného účtu/);
  assert.deepEqual(s.data.ucty.map((u) => u.id), ['jiny']);
  assert.deepEqual(s.data.stavy.map((x) => x.id), ['s0']);
  assert.equal(s.data.pohyby.length, 0);
  assert.equal(s.data.trvale_platby.length, 0);
  assert.equal(s.config.ucet_vyplaty, '');
  // nahrání znovu: nic není „už naimportováno“
  await utraty.akce['ib.soubor'](ctx(), { files: [new File([CSV], 'export.csv')] });
  assert.ok(ui.ib.navrh.polozky.every((p) => p.vybrano));
});

test('smazání účtu: zrušení prvního dotazu nic nesmaže', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const ucty = (await import('../js/moduly/ucty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty'] }, data: { ucty: [{ id: 'a', banka: 'B', nazev: 'N', aktivni: true }], stavy: [{ id: 's', ucet_id: 'a', datum: '2026-12-01', zustatek: 1 }], pohyby: [] } });
  const r = await ucty.akce['ucty.smazatVse'](vytvorKontext({ store: s, dnes: '2026-12-06', potvrd: () => false }), { dataset: { id: 'a' } });
  assert.equal(r, false);
  assert.equal(s.data.ucty.length, 1);
  assert.equal(s.data.stavy.length, 1);
});
