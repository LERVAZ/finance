/* Zůstatky účtů dopočítané od posledního zadaného stavu.

   Kotva = poslední stav účtu zadaný člověkem (Zápis → Stavy, import, průvodce). Stavy se zdrojem „pohyb“
   (starší verze je zapisovala při převodech na spořicí) kotvou nejsou – stejný pohyb se tu započítá z listu pohyby.

   Od kotvy se k zůstatku přičítá / odečítá:
   - pohyby: Příjem +, Výdaj − (z vybraného účtu, jinak z účtu výplaty), Na spořicí (běžný → spořicí),
     starší typy Ze spořicího (spořicí −) a Převod ze spořicího (spořicí → běžný),
   - trvalé platby v jejich den (Výdaj / Investice −, Příjem +, Převod z účtu na účet),
   - ČSOB Drobné: zaokrouhlení plateb na 20 Kč (−), samotná investice Drobných z výpisu se nepočítá,
   - výnosy dluhopisů na účet výnosu (zapsaný výnos, jinak plánovaný),
   - dorovnání: když by účet výplaty skončil den pod nastavenou částkou (cfg.bezny_minimum, jinak 0),
     chybějící částka se vezme ze spořicího účtu (viz doplnekBezneho).

   Stejný den jako kotva: počítají se jen pohyby zapsané až po zadání stavu (sloupec zapsano).
   Trvalé platby a výnosy v den kotvy už v zadaném zůstatku jsou. */
import { iso, rozloz, dniVMesici } from './datumy.js';
import { jeVyplata, platiOd } from './obdobi.js';
import { denVynosu } from './produkty.js';

export const TYP_ZDROJ_KOTVY = (s) => s.zdroj !== 'pohyb';

/** Poslední stav účtu (kotva) do data včetně. Při stejném datu platí později zapsaný řádek. */
export function kotva(stavy, id, kDatu) {
  let nej = null, nejI = -1;
  (stavy || []).forEach((s, i) => {
    if (s.ucet_id !== id || !s.datum || s.zustatek === null || s.zustatek === undefined || s.zustatek === '' || !TYP_ZDROJ_KOTVY(s)) return;
    if (kDatu && s.datum > kDatu) return;
    if (!nej || s.datum > nej.datum || (s.datum === nej.datum && i > nejI)) { nej = s; nejI = i; }
  });
  return nej ? { datum: nej.datum, zustatek: Number(nej.zustatek), zapsano: nej.zapsano || '' } : null;
}

/** Kolik Kč na běžném účtu vždy nechat (cfg.bezny_minimum); bez spořicího účtu se nedorovnává nic. */
export function beznyMinimum(cfg = {}) {
  const m = Number(cfg.bezny_minimum);
  return cfg.ucet_sporici && m > 0 ? m : 0;
}

/**
 * Kolik doplnit na běžný účet ze spořicího na konci dne.
 * z = zůstatek na konci dne, odchozi = kolik ten den z běžného odešlo, min = kolik nechávat.
 * Doplní se do min, ale nejvýš tolik, kolik ten den odešlo (zůstatek, který byl pod min už předtím,
 * se sám nedoplňuje); mínus se dorovná vždy.
 */
export function doplnekBezneho(z, odchozi, min = 0) {
  if (z >= min) return 0;
  return Math.max(0, -z, Math.min(min - z, Math.max(0, odchozi)));
}

/** Dny v měsících mezi od (bez) a do (včetně), kdy připadá den v měsíci. */
export function dnyMezi(den, od, doDatum) {
  const out = [];
  if (!(den >= 1) || !od || od >= doDatum) return out;
  let [y, m] = rozloz(od);
  for (;;) {
    const d = iso(y, m, Math.min(den, dniVMesici(y, m)));
    if (d > doDatum) break;
    if (d > od) out.push(d);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

/** Výnosy dluhopisů v (od, do]: zapsané, jinak podle plánu v nejzazší den výnosu (pokud výnos není zapsaný jako trvalá platba).
    Zapsaný výnos 0 Kč („nepřišlo“) zastaví plán za svůj měsíc. */
export function vynosyDluhopisu({ dluhopisy = [], vynosy = [], trvale = [], od, doDatum }) {
  const out = [];
  for (const x of dluhopisy) {
    if (x.aktivni === false || !x.ucet_id) continue;
    const zapsane = vynosy.filter((v) => v.dluhopis_id === x.id && v.datum);
    zapsane.filter((v) => v.datum > od && v.datum <= doDatum)
      .forEach((v) => out.push({ datum: v.datum, castka: Number(v.castka) || 0, ucet_id: x.ucet_id, popis: 'Výnos ' + x.nazev }));
    if (!x.prvni_vynos || !Number(x.vynos_mesicne)) continue;
    // výnos zapsaný jako trvalá platba (příjem) by se počítal dvakrát
    const jakoTrvala = trvale.some((t) => t.aktivni !== false && t.typ === 'Příjem' && (String(t.nazev || '').toLowerCase().includes(String(x.nazev || '').toLowerCase())
      || (Number(t.castka) === Number(x.vynos_mesicne) && (t.ucet_id || '') === (x.ucet_id || ''))));
    if (jakoTrvala) continue;
    dnyMezi(denVynosu(x), od, doDatum).forEach((d) => {
      if (d.slice(0, 7) < x.prvni_vynos.slice(0, 7) || (x.splatnost && d > x.splatnost)) return;
      if (zapsane.some((v) => String(v.datum).slice(0, 7) === d.slice(0, 7))) return;
      out.push({ datum: d, castka: Number(x.vynos_mesicne), ucet_id: x.ucet_id, popis: 'Výnos ' + x.nazev + ' (plán)' });
    });
  }
  return out;
}

/** Pohyb → změny na účtech [{ ucet_id, castka (+/−) }]. */
export function zmenyPohybu(p, cfg = {}) {
  const c = Math.abs(Number(p.castka) || 0);
  const bezny = cfg.ucet_vyplaty || '', sporici = cfg.ucet_sporici || '';
  switch (p.typ) {
    case 'Příjem': return [{ ucet_id: p.ucet_id || bezny, castka: c }];
    case 'Výdaj': return [{ ucet_id: p.ucet_id || bezny, castka: -c }];
    case 'Na spořicí': return [{ ucet_id: bezny, castka: -c }, { ucet_id: p.ucet_id || sporici, castka: c }];
    case 'Ze spořicího': return [{ ucet_id: p.ucet_id || sporici, castka: -c }];
    case 'Převod ze spořicího': return [{ ucet_id: p.ucet_id || sporici, castka: -c }, { ucet_id: bezny, castka: c }];
    default: return [];
  }
}

/** Trvalá platba → změny na účtech. */
function zmenyTrvale(t) {
  const c = Math.abs(Number(t.castka) || 0);
  if (t.typ === 'Příjem') return [{ ucet_id: t.ucet_id, castka: c }];
  if (t.typ === 'Převod' && t.na_ucet_id) return [{ ucet_id: t.ucet_id, castka: -c }, { ucet_id: t.na_ucet_id, castka: c }];
  return [{ ucet_id: t.ucet_id, castka: -c }];
}

/**
 * Zůstatky všech účtů k datu.
 * vstup: { ucty, stavy, pohyby, trvale, dluhopisy, dluhopisVynosy, cfg, dnes }
 * vrací Map id → { zustatek, kotva, zmeny: [{ datum, popis, castka, druh }], dorovnano }
 */
export function vypoctiZustatky({ ucty = [], stavy = [], pohyby = [], trvale = [], dluhopisy = [], dluhopisVynosy = [], drobne = [], vynechat = null, cfg = {}, dnes }) {
  const vysl = new Map();
  for (const u of ucty) {
    const k = kotva(stavy, u.id, dnes);
    vysl.set(u.id, { zustatek: k ? k.zustatek : null, kotva: k, zmeny: [], dorovnano: 0 });
  }
  const kotvy = [...vysl.values()].map((v) => v.kotva).filter(Boolean);
  if (!kotvy.length) return vysl;
  const od = kotvy.map((k) => k.datum).sort()[0];

  // počítá se událost pro daný účet? (po kotvě; v den kotvy jen pohyb zapsaný po stavu)
  const plati = (id, datum, zapsano) => {
    const v = vysl.get(id);
    if (!v || !v.kotva) return false;
    if (datum > v.kotva.datum) return true;
    return datum === v.kotva.datum && !!zapsano && !!v.kotva.zapsano && zapsano > v.kotva.zapsano;
  };

  const udalosti = [];
  for (const p of pohyby) {
    if (!p.datum || p.datum < od || p.datum > dnes || (vynechat && vynechat(p))) continue;
    zmenyPohybu(p, cfg).forEach((z) => udalosti.push({ datum: p.datum, zapsano: p.zapsano || '', ...z, popis: p.popis || p.typ, druh: 'pohyb' }));
  }
  for (const t of trvale) {
    if (t.aktivni === false || !t.ucet_id || !(Number(t.den) >= 1)) continue;
    // výplata se počítá ze zapsaného příjmu (pohyby), ne z trvalé platby – jinak by byla dvakrát
    if (t.typ === 'Příjem' && jeVyplata({ typ: 'Příjem', datum: 'x', popis: t.nazev, castka: t.castka }, cfg.vyplata_castka)) continue;
    dnyMezi(Number(t.den), od, dnes).filter((d) => platiOd(t, d)).forEach((d) => zmenyTrvale(t).forEach((z) => udalosti.push({ datum: d, ...z, popis: t.nazev, druh: 'trvala' })));
  }
  // ČSOB Drobné: zaokrouhlení plateb se z účtu odečítá hned (střádá se bokem v modulu Fondy)
  for (const d of drobne) {
    if (!d.datum || d.datum < od || d.datum > dnes) continue;
    udalosti.push({ datum: d.datum, zapsano: d.zapsano || '', ucet_id: d.ucet_id, castka: -d.odlozeno, popis: 'Drobné do fondu (' + d.popis + ')', druh: 'drobne' });
  }
  vynosyDluhopisu({ dluhopisy, vynosy: dluhopisVynosy, trvale, od, doDatum: dnes })
    .forEach((v) => udalosti.push({ datum: v.datum, ucet_id: v.ucet_id, castka: v.castka, popis: v.popis, druh: 'vynos' }));

  // po dnech: nejdřív příjmy, pak výdaje; na konci dne případné dorovnání ze spořicího
  udalosti.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : (b.castka > 0) - (a.castka > 0)));
  const bezny = cfg.ucet_vyplaty, sporici = cfg.ucet_sporici;
  // Den, kdy byl zadán stav spořicího: dorovnání plateb zapsaných ještě před tím stavem už v zadaném
  // zůstatku spořicího je, takže se od spořicího znovu neodečítá (běžný se dorovná i tak).
  const minimum = beznyMinimum(cfg);
  let zacatekDne = null, predStavemSporiciho = 0, odchoziDne = 0, odchoziPredStavem = 0;
  const dorovnej = (datum) => {
    const b = vysl.get(bezny), s = vysl.get(sporici);
    if (!b || !s || !b.kotva || !s.kotva || bezny === sporici || datum < b.kotva.datum || datum < s.kotva.datum) return;
    const c = doplnekBezneho(b.zustatek, odchoziDne, minimum);
    if (!c) return;
    let uzVeStavu = 0;
    if (datum === s.kotva.datum && s.kotva.zapsano && zacatekDne !== null) {
      uzVeStavu = Math.min(c, doplnekBezneho(zacatekDne + predStavemSporiciho, odchoziPredStavem, minimum));
    }
    const zeSporiciho = c - uzVeStavu;
    b.zustatek += c; s.zustatek -= zeSporiciho; b.dorovnano += c;
    b.zmeny.push({ datum, popis: 'Dorovnáno ze spořicího účtu', castka: c, druh: 'dorovnani' });
    if (zeSporiciho) s.zmeny.push({ datum, popis: 'Dorovnání běžného účtu', castka: -zeSporiciho, druh: 'dorovnani' });
  };
  let den = null;
  const sk = sporici ? vysl.get(sporici) : null;
  for (const e of udalosti) {
    if (den && e.datum !== den) dorovnej(den);
    if (e.datum !== den) {
      const b = vysl.get(bezny);
      zacatekDne = b && b.kotva ? b.zustatek : null; predStavemSporiciho = 0; odchoziDne = 0; odchoziPredStavem = 0;
    }
    den = e.datum;
    if (!plati(e.ucet_id, e.datum, e.zapsano)) continue;
    const v = vysl.get(e.ucet_id);
    if (e.ucet_id === bezny && e.castka < 0) odchoziDne -= e.castka;
    if (e.ucet_id === bezny && sk && sk.kotva && e.datum === sk.kotva.datum && (!e.zapsano || !sk.kotva.zapsano || e.zapsano <= sk.kotva.zapsano)) {
      predStavemSporiciho += e.castka;
      if (e.castka < 0) odchoziPredStavem -= e.castka;
    }
    v.zustatek += e.castka;
    v.zmeny.push({ datum: e.datum, popis: e.popis, castka: e.castka, druh: e.druh });
  }
  if (den) dorovnej(den);
  return vysl;
}
