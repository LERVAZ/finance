import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import utraty from '../js/moduly/utraty.js';
import ucty from '../js/moduly/ucty.js';

// Smyšlená data, žádné skutečné částky.
function kontext({ sporici = true, pohyby = null, ui = {} } = {}) {
  const s = new PametUloziste({ config: { moduly: ['ucty', 'utraty', 'trvale'], ucet_vyplaty: 'b', ucet_sporici: sporici ? 's' : '', vyplata_den: 10, vyplata_castka: 30000 },
    data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, ...(sporici ? [{ id: 's', banka: 'A', nazev: 'Spořka', typ: 'sporici' }] : [])],
      stavy: [{ datum: '2026-11-01', ucet_id: 'b', zustatek: 0, zdroj: 'ručně', zapsano: '2026-11-01 08:00:00' }],
      pohyby: pohyby || [{ id: 'v', datum: '2026-11-10', typ: 'Příjem', popis: 'Výplata', castka: 30000, kategorie: 'Výplata', ucet_id: 'b' },
        { id: 'x', datum: '2026-11-12', typ: 'Výdaj', popis: 'Nákup', castka: 40000, kategorie: 'Jídlo', ucet_id: 'b' }],
      trvale_platby: [] } });
  return vytvorKontext({ store: s, dnes: '2026-11-20', ui });
}
const textKarty = (ctx, id) => String(utraty.karty(ctx).find((k) => k.id === (id === 'vyplata' ? 'mesic' : id)).html);

test('předchozí období bez plateb: „nejsou data“ místo čísla', () => {
  const t = textKarty(kontext(), 'vyplata');
  assert.match(t, /nejsou data/);
  assert.doesNotMatch(t, /utraceno navíc/);
});

test('bez spořicího účtu se řádek o spořicím neukáže; se spořicím záporné = „ze spořicího ubylo“', () => {
  assert.doesNotMatch(textKarty(kontext({ sporici: false }), 'vyplata'), /spořicí/);
  const t = textKarty(kontext(), 'vyplata');
  assert.match(t, /ze spořicího ubylo/);
  assert.doesNotMatch(t, /na spořicí přibylo/);
});

test('rozkliknutí „zbývá“: rozpis příjmy − výdaje a odkaz do Útrat', () => {
  const ui = { tab: 'prehled' };
  const ctx = kontext({ ui });
  utraty.akce['utraty.rozpis'](ctx, { dataset: { hodnota: 'C' } });
  assert.equal(ui.rozpis, 'C');
  const t = textKarty(kontext({ ui }), 'vyplata');
  assert.match(t, /rozpis-obdobi/);
  assert.match(t, /Ostatní výdaje/);
  assert.match(t, /Otevřít období v Útratách/);
  let kam = null;
  const c2 = vytvorKontext({ store: ctx.store, dnes: '2026-11-20', ui, prejdi: (tab) => { kam = tab; } });
  utraty.akce['utraty.otevritObdobi'](c2, { dataset: { hodnota: '2026-10' } });
  assert.equal(kam, 'utraty');
  assert.equal(ui.obdobi, '2026-10');
  assert.equal(ui.rozpis, '');
});

test('Přehled: běžné i spořicí účty v jedné dlaždici', () => {
  const k = ucty.karty(kontext());
  assert.equal(k.length, 1);
  assert.equal(k[0].nazev, 'Účty');
  const t = String(k[0].html);
  assert.match(t, /Běžné/);
  assert.match(t, /Spořicí/);
  assert.equal(ucty.karty(kontext({ sporici: false }))[0].nazev, 'Běžné účty');
});
