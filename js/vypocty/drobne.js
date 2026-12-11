/* ČSOB Drobné: každá platba z účtu se zaokrouhlí nahoru na celých 20 Kč, rozdíl se hned odečte z účtu
   a střádá se bokem. Jakmile je nastřádáno 300 Kč, jde 300 Kč do fondu a zbytek se střádá dál.
   Čisté funkce bez DOM a bez tabulky. Nastavení je v _config pod klíčem „drobne“:
   { od, ucet_id, investice_id, krok (20), prah (300), start (kolik bylo nastřádáno při uložení, podle ČSOB Smart), nastaveno (čas uložení) }.
   Zaokrouhlují se jen platby zapsané až po uložení nastavení – starší už jsou v zadaném stavu ze Smartu. */

export const KROK = 20;
export const PRAH = 300;
export const KATEGORIE_DROBNE = 'Drobné do fondu';

const r2 = (x) => Math.round(x * 100) / 100;

/** Platné nastavení Drobných, nebo null. */
export function nastaveniDrobnych(cfg = {}) {
  const d = cfg.drobne;
  if (!d || typeof d !== 'object' || !d.od || !d.investice_id) return null;
  return { od: String(d.od).slice(0, 10), ucet_id: d.ucet_id || '', investice_id: d.investice_id, krok: Number(d.krok) || KROK, prah: Number(d.prah) || PRAH, start: Math.max(0, Number(d.start) || 0), nastaveno: String(d.nastaveno || '') };
}

/** Kolik se z platby odloží: do nejbližších celých `krok` Kč nahoru (platba dělitelná krokem nic). */
export function zaokrouhleni(castka, krok = KROK) {
  const c = r2(Math.abs(Number(castka) || 0));
  if (!c) return 0;
  return r2(Math.ceil(c / krok - 1e-9) * krok - c);
}

/** Je pohyb samotná investice ČSOB Drobné z výpisu? (ta se nepočítá, drobné už jsou odečtené po kouskách) */
export function jeInvesticeDrobnych(p) {
  return p.kategorie === KATEGORIE_DROBNE || /drobn[eé]/i.test(p.popis || '') || /částka\s+[\d.,]+\s*czk\s+vrácena\s+na\s+účet/i.test(p.popis || '');
}

/** Počítá se pohyb do Drobných? Výdaj z nastaveného účtu od data zapnutí (trvalé platby nejsou pohyby). */
function platbaDoDrobnych(p, n, ucetVyplaty) {
  if (p.typ !== 'Výdaj' || !p.datum || p.datum < n.od) return false;
  // platba zapsaná před uložením nastavení už je v zadaném stavu (bez času zápisu: jen po dni od)
  if (n.nastaveno && (p.zapsano ? String(p.zapsano) <= n.nastaveno : p.datum <= n.od)) return false;
  if ((p.ucet_id || ucetVyplaty || '') !== (n.ucet_id || ucetVyplaty || '')) return false;
  return !jeInvesticeDrobnych(p);
}

/**
 * Výpočet Drobných k datu.
 * vstup: { pohyby, historie (investice_historie), cfg, dnes }
 * vrací null (nenastaveno) nebo {
 *   n (nastavení), drobne: [{ datum, zapsano, popis, castka (platba), odlozeno, ucet_id, pohyb_id }],
 *   prevody: [{ datum, castka }], nastradano (do dalšího převodu), odlozenoCelkem,
 *   stav: { datum, hodnota } (poslední zadaná hodnota fondu), prevodyPoStavu, hodnotaFondu }
 */
export function vypoctiDrobne({ pohyby = [], historie = [], cfg = {}, dnes }) {
  const n = nastaveniDrobnych(cfg);
  if (!n) return null;
  const ucetVyplaty = cfg.ucet_vyplaty || '';
  const platby = pohyby.filter((p) => p.datum <= dnes && platbaDoDrobnych(p, n, ucetVyplaty))
    .sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : String(a.zapsano || '') < String(b.zapsano || '') ? -1 : 1));
  const drobne = [], prevody = [];
  let nastradano = r2(n.start), odlozenoCelkem = 0;
  while (nastradano >= n.prah) { prevody.push({ datum: n.od, castka: n.prah }); nastradano = r2(nastradano - n.prah); }
  for (const p of platby) {
    const o = zaokrouhleni(p.castka, n.krok);
    if (!o) continue;
    drobne.push({ datum: p.datum, zapsano: p.zapsano || '', popis: p.popis || 'Platba', castka: Math.abs(Number(p.castka) || 0), odlozeno: o, ucet_id: p.ucet_id || ucetVyplaty, pohyb_id: p.id });
    nastradano = r2(nastradano + o); odlozenoCelkem = r2(odlozenoCelkem + o);
    while (nastradano >= n.prah) { prevody.push({ datum: p.datum, castka: n.prah }); nastradano = r2(nastradano - n.prah); }
  }
  // poslední zadaná hodnota fondu; převody po tomto dni se k ní přičítají
  const zaznamy = historie.filter((h) => h.investice_id === n.investice_id && h.datum && h.datum <= dnes && h.hodnota !== null && h.hodnota !== undefined && h.hodnota !== '')
    .map((h, i) => ({ ...h, i })).sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.i - b.i));
  const posl = zaznamy[zaznamy.length - 1];
  const stav = posl ? { datum: posl.datum, hodnota: Number(posl.hodnota) || 0 } : null;
  const prevodyPoStavu = r2(prevody.filter((x) => !stav || x.datum > stav.datum).reduce((s, x) => s + x.castka, 0));
  return { n, drobne, prevody, nastradano, odlozenoCelkem, stav, prevodyPoStavu, hodnotaFondu: stav ? r2(stav.hodnota + prevodyPoStavu) : prevodyPoStavu };
}

/** Odložené drobné po měsících, nejnovější první: [{ mesic, odlozeno, plateb, prevodu }]. */
export function drobnePoMesicich(v) {
  const m = new Map();
  for (const d of v.drobne) {
    const k = d.datum.slice(0, 7);
    const x = m.get(k) || { mesic: k, odlozeno: 0, plateb: 0, prevodu: 0 };
    x.odlozeno = r2(x.odlozeno + d.odlozeno); x.plateb++;
    m.set(k, x);
  }
  for (const p of v.prevody) { const k = p.datum.slice(0, 7); if (m.has(k)) m.get(k).prevodu++; }
  return [...m.values()].sort((a, b) => (a.mesic < b.mesic ? 1 : -1));
}
