/* Trvalý příjem v Útratách v seznamu „Další platby a převody“: až když přijde, jen jednou, bez změny součtů. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PametUloziste } from '../js/uloziste/pamet.js';
import { vytvorKontext } from '../js/kontext.js';
import utraty, { pohybySTrvalymi } from '../js/moduly/utraty.js';

const ctxK = (dnes, { pohyby = [], trvaly = {} } = {}) => vytvorKontext({ dnes, ui: {}, store: new PametUloziste({
  config: { moduly: ['ucty', 'utraty', 'trvale'], ucet_vyplaty: 'b', ucet_sporici: 's', vyplata_den: 15, vyplata_castka: 10000 },
  data: { ucty: [{ id: 'b', banka: 'A', nazev: 'Běžný', typ: 'bezny' }, { id: 's', banka: 'A', nazev: 'Spořicí', typ: 'sporici' }],
    trvale_platby: [{ id: 't', den: 21, nazev: 'Od babičky', castka: 1000, typ: 'Příjem', kategorie: 'Dar', ucet_id: 'b', aktivni: true, ...trvaly }],
    pohyby: [{ id: '1', datum: '2026-12-15', typ: 'Příjem', castka: 10000, popis: 'Výplata' },
      { id: '2', datum: '2026-12-18', typ: 'Výdaj', castka: 300, popis: 'Nákup', kategorie: 'Jídlo' },
      { id: '3', datum: '2026-12-23', typ: 'Na spořicí', castka: 500, popis: 'Spoření' }, ...pohyby] } }) });
const seznam = (ctx) => pohybySTrvalymi(ctx.obdobi(ctx.aktualniKlic));

test('po dni příchodu je v seznamu podle data mezi pohyby', () => {
  assert.deepEqual(seznam(ctxK('2026-12-26')).map((x) => x.id), ['3', 't', '2', '1']);
});

test('před dnem příchodu v seznamu není, v den příchodu ano', () => {
  assert.ok(!seznam(ctxK('2026-12-20')).some((x) => x.trvaly));
  assert.ok(seznam(ctxK('2026-12-21')).some((x) => x.trvaly));
});

test('stejný příjem zapsaný ručně je v seznamu jen jednou', () => {
  const r = seznam(ctxK('2026-12-26', { pohyby: [{ id: '4', datum: '2026-12-22', typ: 'Příjem', castka: 1000, popis: 'Babička' }] }));
  assert.deepEqual(r.filter((x) => x.castka === 1000).map((x) => x.id), ['4']);
});

test('neaktivní, na jiný účet nebo s pozdějším „Platí od“ se neukáže', () => {
  for (const trvaly of [{ aktivni: false }, { ucet_id: 's' }, { od: '2026-12-22' }]) {
    assert.ok(!seznam(ctxK('2026-12-26', { trvaly })).some((x) => x.trvaly), JSON.stringify(trvaly));
  }
});

test('záložka Útraty: řádek se štítkem, proklik do trvalých plateb, součty beze změny', () => {
  const ctx = ctxK('2026-12-26');
  const h = utraty.zalozka.render(ctx).toString();
  assert.match(h, /trvalý příjem/);
  assert.match(h, /data-sub="trvale" aria-label="Trvalý příjem Od babičky"/);
  const C = ctx.obdobi(ctx.aktualniKlic);
  assert.equal(C.pohyby.length, 3);
  assert.equal(C.prijmy, 11000);
  assert.equal(C.zbyva, 10700);
});
