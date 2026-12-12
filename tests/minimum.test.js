/* Na běžném účtu vždy nechat nastavenou částku (cfg.bezny_minimum), zbytek výdajů jde ze spořicího. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { vypoctiZustatky, doplnekBezneho, beznyMinimum } from '../js/vypocty/zustatky.js';
import { prectiMinimum } from '../js/texty.js';

const ucty = [{ id: 'b' }, { id: 's' }];
const cfg = (min) => ({ ucet_vyplaty: 'b', ucet_sporici: 's', bezny_minimum: min });

test('doplnekBezneho: doplní do minima, nejvýš kolik ten den odešlo; mínus vždy', () => {
  assert.equal(doplnekBezneho(350, 450, 500), 150);
  assert.equal(doplnekBezneho(500, 450, 500), 0);
  assert.equal(doplnekBezneho(800, 0, 500), 0);
  assert.equal(doplnekBezneho(200, 100, 500), 100); // byl pod minimem už předtím → jen dnešní výdaj
  assert.equal(doplnekBezneho(-50, 0, 0), 50);
  assert.equal(doplnekBezneho(-50, 10, 500), 50);
  assert.equal(doplnekBezneho(-20, 0, 0), 20);
  assert.equal(doplnekBezneho(0, 300, 0), 0);
});

test('beznyMinimum: jen se spořicím účtem a kladnou částkou', () => {
  assert.equal(beznyMinimum(cfg(500)), 500);
  assert.equal(beznyMinimum(cfg('')), 0);
  assert.equal(beznyMinimum({ ucet_vyplaty: 'b', bezny_minimum: 500 }), 0);
});

test('800 na běžném, nechat 500, výdaj 450 → z běžného 300, ze spořicího 150', () => {
  const z = vypoctiZustatky({ ucty, cfg: cfg(500), dnes: '2026-12-12',
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 800, zapsano: '2026-12-10 08:00:00' },
      { datum: '2026-12-10', ucet_id: 's', zustatek: 10000, zapsano: '2026-12-10 08:00:00' }],
    pohyby: [{ datum: '2026-12-11', typ: 'Výdaj', castka: 450, zapsano: '2026-12-11 09:00:00' },
      { datum: '2026-12-12', typ: 'Výdaj', castka: 1000, zapsano: '2026-12-12 09:00:00' }] });
  assert.equal(z.get('b').zustatek, 500);
  assert.equal(z.get('s').zustatek, 10000 - 150 - 1000);
  assert.equal(z.get('b').dorovnano, 1150);
});

test('malý výdaj nad minimem jde celý z běžného; bez minima se chová jako dřív', () => {
  const vstup = (min) => ({ ucty, cfg: cfg(min), dnes: '2026-12-12',
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 800 }, { datum: '2026-12-10', ucet_id: 's', zustatek: 10000 }],
    pohyby: [{ datum: '2026-12-11', typ: 'Výdaj', castka: 200 }, { datum: '2026-12-12', typ: 'Výdaj', castka: 700 }] });
  let z = vypoctiZustatky(vstup(500));
  assert.equal(z.get('b').zustatek, 500);
  assert.equal(z.get('s').zustatek, 10000 - 600);
  z = vypoctiZustatky(vstup(''));
  assert.equal(z.get('b').zustatek, 0);
  assert.equal(z.get('s').zustatek, 10000 - 100);
});

test('běžný zadaný pod minimem se sám nedoplňuje, další výdaj jde celý ze spořicího', () => {
  const z = vypoctiZustatky({ ucty, cfg: cfg(500), dnes: '2026-12-12',
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 300 }, { datum: '2026-12-10', ucet_id: 's', zustatek: 10000 }],
    pohyby: [{ datum: '2026-12-11', typ: 'Příjem', castka: 50 }, { datum: '2026-12-12', typ: 'Výdaj', castka: 100 }] });
  assert.equal(z.get('b').zustatek, 350);
  assert.equal(z.get('s').zustatek, 9900);
});

test('bez spořicího účtu se minimum nepoužije', () => {
  const z = vypoctiZustatky({ ucty, cfg: { ucet_vyplaty: 'b', bezny_minimum: 500 }, dnes: '2026-12-12',
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 800 }, { datum: '2026-12-10', ucet_id: 's', zustatek: 10000 }],
    pohyby: [{ datum: '2026-12-11', typ: 'Výdaj', castka: 450 }] });
  assert.equal(z.get('b').zustatek, 350);
  assert.equal(z.get('s').zustatek, 10000);
});

test('stav spořicího zadaný po platbě týž den: dorovnání do minima se znovu neodečte', () => {
  const z = vypoctiZustatky({ ucty, cfg: cfg(500), dnes: '2026-12-12',
    stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 800, zapsano: '2026-12-10 08:00:00' },
      { datum: '2026-12-10', ucet_id: 's', zustatek: 10000, zapsano: '2026-12-10 08:00:00' },
      { datum: '2026-12-12', ucet_id: 's', zustatek: 9850, zapsano: '2026-12-12 10:05:00' }],
    pohyby: [{ datum: '2026-12-12', typ: 'Výdaj', castka: 450, zapsano: '2026-12-12 10:00:00' }] });
  assert.equal(z.get('b').zustatek, 500);
  assert.equal(z.get('s').zustatek, 9850);
});

test('Útraty: dorovnání běžného počítá s minimem', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const data = (min) => new PametUloziste({ config: { moduly: ['ucty', 'utraty'], ucet_vyplaty: 'b', ucet_sporici: 's', vyplata_den: 15, vyplata_castka: 10000, bezny_minimum: min },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
      stavy: [{ datum: '2026-11-10', ucet_id: 'b', zustatek: 0, zdroj: 'ručně' }, { datum: '2026-11-10', ucet_id: 's', zustatek: 50000, zdroj: 'ručně' }],
      pohyby: [{ id: '1', datum: '2026-11-15', typ: 'Příjem', castka: 10000, popis: 'Výplata', zapsano: '2026-11-15 08:00:00' },
        { id: '2', datum: '2026-11-15', typ: 'Na spořicí', castka: 9200, zapsano: '2026-11-15 08:01:00' },
        { id: '3', datum: '2026-11-27', typ: 'Výdaj', castka: 600, kategorie: 'Jídlo', zapsano: '2026-11-27 10:00:00' }] } });
  let ctx = vytvorKontext({ store: data(500), dnes: '2026-12-01' });
  let C = ctx.obdobi(ctx.aktualniKlic);
  // na běžném 800 → výdaj 600 → 200, doplní se 300 do 500
  assert.equal(C.dorovnano, 300);
  assert.equal(C.naBeznem, 500);
  assert.equal(ctx.zustatekUctu('b', '2026-12-01'), 500);
  ctx = vytvorKontext({ store: data(''), dnes: '2026-12-01' });
  C = ctx.obdobi(ctx.aktualniKlic);
  assert.equal(C.dorovnano, 0);
  assert.equal(C.naBeznem, 200);
});

test('prectiMinimum: prázdné = nenastaveno, číslo s mezerami a čárkou, záporné je chyba', () => {
  assert.equal(prectiMinimum(''), '');
  assert.equal(prectiMinimum('  '), '');
  assert.equal(prectiMinimum('500'), 500);
  assert.equal(prectiMinimum('1 500,5'), 1500.5);
  assert.equal(prectiMinimum('0'), 0);
  assert.throws(() => prectiMinimum('-5'));
  assert.throws(() => prectiMinimum('abc'));
});

test('Účty: proklik z Přehledu otevře formulář a uložení zapíše jen bezny_minimum', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const ucty = (await import('../js/moduly/ucty.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty'], ucet_vyplaty: 'b', ucet_sporici: 's' },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
      stavy: [{ datum: '2026-12-10', ucet_id: 'b', zustatek: 800, zdroj: 'ručně' }, { datum: '2026-12-10', ucet_id: 's', zustatek: 10000, zdroj: 'ručně' }] } });
  const ui = {}; let kam = null;
  const ctx = () => vytvorKontext({ store: s, dnes: '2026-12-12', ui, prejdi: (t) => { kam = t; } });
  const karta = ucty.karty(ctx())[0].html.toString();
  assert.match(karta, /data-akce="ucty.otevritMinimum" data-id="b"/);
  assert.match(karta, /nastavit, kolik na účtu nechat/);
  await ucty.akce['ucty.otevritMinimum'](ctx(), { dataset: { id: 'b' } });
  assert.equal(kam, 'ucty');
  assert.equal(ui.ucet, 'b'); assert.equal(ui.minimum, 'b'); assert.equal(ui.banka, 'A');
  const p = ucty.polozky(ctx()).find((x) => x.id === 'b');
  assert.match(String(p.formular), /ucty.minimumUlozit/);
  assert.ok(!ucty.polozky(ctx()).find((x) => x.id === 's').formular);
  const pred = JSON.stringify(s.config);
  await ucty.akce['ucty.minimumUlozit'](ctx(), {}, { bezny_minimum: '500' });
  const po = { ...s.config }; delete po.bezny_minimum;
  assert.equal(JSON.stringify(po), pred);
  assert.equal(s.config.bezny_minimum, 500);
  assert.equal(ui.minimum, '');
  assert.match(ucty.karty(ctx())[0].html.toString(), /vždy nechat 500/);
  assert.equal(ctx().zustatekUctu('b', '2026-12-12'), 800);
});
