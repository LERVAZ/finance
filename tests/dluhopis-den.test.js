/* Výnos dluhopisu: nejzazší den v měsíci (vynos_den), zapsaný dřív, „nepřišel“. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { denVynosu, terminyVynosu, souhrnDluhopisu } from '../js/vypocty/produkty.js';
import { vypoctiZustatky } from '../js/vypocty/zustatky.js';
import { nejblizsiPlatby } from '../js/vypocty/platby.js';
import { prectiEditor } from '../js/editor.js';
import { TABULKY, VERZE_SCHEMATU } from '../js/schema.js';

const dl = (x = {}) => ({ id: 'd1', nazev: 'Dluhopis', vklad: 100000, vynos_mesicne: 500, prvni_vynos: '2026-10-15', splatnost: '2027-12-15', ucet_id: 'r', aktivni: true, ...x });
const zustatek = (dluhopis, vynosy, dnes) => vypoctiZustatky({ ucty: [{ id: 'r' }], dnes, cfg: {},
  stavy: [{ datum: '2026-12-01', ucet_id: 'r', zustatek: 1000, zdroj: 'ručně' }], dluhopisy: [dluhopis], dluhopisVynosy: vynosy }).get('r').zustatek;

test('schéma: dluhopisy mají sloupec vynos_den na konci', () => {
  const s = TABULKY.dluhopisy.sloupce.map((x) => x[0]);
  assert.equal(s[s.length - 1], 'vynos_den');
  assert.equal(VERZE_SCHEMATU, 6);
});

test('denVynosu: nejzazší den, jinak den prvního výnosu', () => {
  assert.equal(denVynosu(dl()), 15);
  assert.equal(denVynosu(dl({ vynos_den: 20 })), 20);
  assert.equal(denVynosu(dl({ vynos_den: '' })), 15);
  assert.equal(denVynosu(dl({ vynos_den: 40 })), 15);
});

test('termíny výnosu podle nejzazšího dne', () => {
  const t = terminyVynosu(dl({ vynos_den: 20 }));
  assert.deepEqual(t.slice(0, 3), ['2026-10-20', '2026-11-20', '2026-12-20']);
  assert.equal(terminyVynosu(dl({ vynos_den: 31 }))[4], '2027-02-28');
});

test('zůstatek: výnos podle plánu až v nejzazší den', () => {
  assert.equal(zustatek(dl(), [], '2026-12-16'), 1500); // bez nastavení jako dřív: 15.
  assert.equal(zustatek(dl({ vynos_den: 20 }), [], '2026-12-16'), 1000);
  assert.equal(zustatek(dl({ vynos_den: 20 }), [], '2026-12-20'), 1500);
});

test('zůstatek: zapsaný dřív nahradí plán, „nepřišel“ (0 Kč) plán zastaví, pozdější příchod se přičte jednou', () => {
  const d = dl({ vynos_den: 20 });
  assert.equal(zustatek(d, [{ dluhopis_id: 'd1', datum: '2026-12-16', castka: 480 }], '2026-12-31'), 1480);
  const neprislo = { dluhopis_id: 'd1', datum: '2026-12-16', castka: 0, poznamka: 'nepřišlo' };
  assert.equal(zustatek(d, [neprislo], '2026-12-31'), 1000);
  assert.equal(zustatek(d, [neprislo, { dluhopis_id: 'd1', datum: '2026-12-28', castka: 500 }], '2026-12-31'), 1500);
});

test('nejbližší platby: výnos v nejzazší den, po „nepřišel“ už ne', () => {
  const n = nejblizsiPlatby({ dnes: '2026-12-16', vyplataDen: 20, dluhopisy: [dl({ vynos_den: 20 })] });
  assert.ok(n.some((p) => p.zdroj === 'dluhopis' && p.d === '2026-12-20'));
  const n2 = nejblizsiPlatby({ dnes: '2026-12-16', vyplataDen: 20, dluhopisy: [dl({ vynos_den: 20 })], dluhopisVynosy: [{ dluhopis_id: 'd1', datum: '2026-12-16', castka: 0 }] });
  assert.ok(!n2.some((p) => p.zdroj === 'dluhopis' && p.d === '2026-12-20'));
});

test('souhrn: „nepřišel“ se nepočítá jako připsaný, ostatní měsíce podle plánu', () => {
  const s = souhrnDluhopisu(dl({ vynos_den: 20 }), [{ dluhopis_id: 'd1', datum: '2026-12-16', castka: 0 }], '2026-12-31');
  assert.equal(s.pripsano, 2); // říjen, listopad podle plánu
  assert.equal(s.vydelano, 1000);
});

test('editor: den výnosu musí být celé číslo 1–31', async () => {
  const mod = (await import('../js/moduly/dluhopis.js')).default;
  const def = mod.editory.dluhopisy;
  const zaklad = { nazev: 'X', vklad: '1000', vynos_mesicne: '10', prvni_vynos: '2026-10-15', splatnost: '2027-10-15' };
  assert.equal(prectiEditor(def, { ...zaklad, vynos_den: '20' }).vynos_den, 20);
  assert.equal(prectiEditor(def, { ...zaklad, vynos_den: '' }).vynos_den, null);
  assert.throws(() => prectiEditor(def, { ...zaklad, vynos_den: '40' }));
  assert.throws(() => prectiEditor(def, { ...zaklad, vynos_den: '2,5' }));
});

test('tlačítko „Tento měsíc nepřišel“ a jeho zrušení', async () => {
  const { PametUloziste } = await import('../js/uloziste/pamet.js');
  const { vytvorKontext } = await import('../js/kontext.js');
  const mod = (await import('../js/moduly/dluhopis.js')).default;
  const s = new PametUloziste({ config: { moduly: ['ucty', 'dluhopis'] },
    data: { ucty: [{ id: 'r', banka: 'R', nazev: 'Účet', typ: 'bezny' }], stavy: [{ datum: '2026-12-01', ucet_id: 'r', zustatek: 1000, zdroj: 'ručně' }],
      dluhopisy: [dl({ vynos_den: 20 })] } });
  const ctx = (dnes = '2026-12-16') => vytvorKontext({ store: s, dnes });
  let p = mod.polozky(ctx())[0];
  assert.ok(p.detail.some(([l, v]) => l === 'Výnos tento měsíc' && /čeká se \(plán 20\. 12\.\)/.test(v)));
  assert.ok(p.tlacitka.some((t) => t.akce === 'dluhopis.neprislo'));
  await mod.akce['dluhopis.neprislo'](ctx(), { dataset: { id: 'd1' } });
  assert.equal(s.data.dluhopis_vynosy.length, 1);
  assert.equal(s.data.dluhopis_vynosy[0].castka, 0);
  await assert.rejects(() => mod.akce['dluhopis.neprislo'](ctx(), { dataset: { id: 'd1' } }));
  assert.equal(ctx('2026-12-31').zustatekUctu('r', '2026-12-31'), 1000);
  p = mod.polozky(ctx())[0];
  assert.ok(p.detail.some(([l, v]) => l === 'Výnos tento měsíc' && v === 'nepřišel'));
  assert.ok(p.tlacitka.some((t) => t.akce === 'dluhopis.neprisloZrusit'));
  await mod.akce['dluhopis.neprisloZrusit'](ctx(), { dataset: { id: 'd1' } });
  assert.equal(s.data.dluhopis_vynosy.length, 0);
  assert.equal(ctx('2026-12-31').zustatekUctu('r', '2026-12-31'), 1500);
});
