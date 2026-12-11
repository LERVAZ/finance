/* Import pohybů z exportu banky (CSV). Čisté funkce bez DOM a bez tabulky.
   Soubor se čte jen v prohlížeči, nikam se neposílá. Zatím formát ČSOB (internetové bankovnictví → Pohyby → Export CSV). */
import { rozloz } from './datumy.js';
import { jeVydaj } from './utraty.js';
import { jeVyplata, platiOd } from './obdobi.js';
import { nastaveniDrobnych } from './drobne.js';

const VYPLATA = 'Výplata';
/**
 * Kategorie příchozí platby: stejný popis jako dřív zapsaný příjem s kategorií → stejná kategorie;
 * jinak výplata (slova výplata/mzda/plat nebo aspoň 60 % očekávané výplaty); jinak „Ostatní příjmy“.
 */
export function kategoriePrijmu(r, pohyby = [], cfg = {}, seznam = []) {
  const n = norm(r.popis);
  const drive = n && pohyby.find((x) => x.typ === 'Příjem' && x.kategorie && norm(x.popis) === n);
  if (drive) return drive.kategorie;
  if (jeVyplata({ typ: 'Příjem', datum: r.datum || 'x', popis: [r.popis, r.protistrana].filter(Boolean).join(' '), castka: r.castka }, cfg.vyplata_castka)) return VYPLATA;
  return seznam.includes('Ostatní příjmy') || !seznam.length ? 'Ostatní příjmy' : seznam[seznam.length - 1];
}

/** Rozdělí CSV na řádky a buňky (oddělovač ; nebo ,, uvozovky "…" se zdvojenými "" uvnitř). */
export function rozdelCsv(text, oddelovac = ';') {
  const out = [];
  let radek = [], bunka = '', uvoz = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (uvoz) {
      if (c === '"') { if (text[i + 1] === '"') { bunka += '"'; i++; } else uvoz = false; } else bunka += c;
    } else if (c === '"' && bunka === '') uvoz = true;
    else if (c === oddelovac) { radek.push(bunka); bunka = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      radek.push(bunka); out.push(radek); radek = []; bunka = '';
    } else bunka += c;
  }
  if (bunka !== '' || radek.length) { radek.push(bunka); out.push(radek); }
  return out;
}

const cisloCs = (s) => {
  const t = String(s ?? '').replace(/[\s ]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return isNaN(n) ? null : n;
};
const datumCs = (s) => {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(String(s || '').trim());
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : null;
};
const norm = (s) => String(s || '').trim().toLocaleLowerCase('cs');

/** Formáty bank: pozná se podle hlavičky. */
const FORMATY = [{
  banka: 'ČSOB',
  pozna: (h) => h.includes('datum zaúčtování') && h.includes('id transakce') && h.includes('zůstatek'),
  radek: (r, s) => {
    const zprava = r[s['zpráva']] || '';
    const misto = /Místo:\s*(.+)$/i.exec(zprava);
    const protistrana = (r[s['jméno protistrany']] || '').trim();
    const trvaly = (r[s['název trvalého příkazu']] || '').trim();
    const ucet = (r[s['číslo protiúčtu']] || '').trim();
    const kod = (r[s['kód banky protiúčtu']] || '').trim();
    return {
      datum: datumCs(r[s['datum zaúčtování']]),
      castka: cisloCs(r[s['částka']]),
      mena: (r[s['měna']] || '').trim(),
      zustatek: cisloCs(r[s['zůstatek']]),
      protiucet: ucet ? ucet + (kod ? '/' + kod : '') : '',
      protistrana,
      trvalyPrikaz: trvaly,
      operace: (r[s['označení operace']] || '').trim(),
      kategorieBanky: (r[s['kategorie']] || '').trim(),
      txId: (r[s['id transakce']] || '').trim(),
      popis: trvaly || protistrana || (misto ? misto[1].trim() : '') || zprava.trim() || (r[s['označení operace']] || '').trim()
    };
  },
  cisloUctu: (radky, s) => (radky[0] ? (radky[0][s['číslo účtu']] || '').trim() : '')
}];

/**
 * Přečte export banky. Vrací { banka, cisloUctu, radky: [...nejnovější první], od, do, zustatek, zustatekDatum }.
 * Vyhodí chybu se srozumitelnou hláškou, když formát nezná.
 */
export function prectiExportBanky(text) {
  const t = String(text || '').replace(/^﻿/, '');
  const radky = rozdelCsv(t, ';');
  const iH = radky.findIndex((r) => FORMATY.some((f) => f.pozna(r.map(norm))));
  if (iH < 0) throw new Error('Tenhle soubor neumím přečíst. Zatím umím export pohybů z ČSOB ve formátu CSV (internetové bankovnictví → Pohyby → Export).');
  const hl = radky[iH].map(norm);
  const f = FORMATY.find((x) => x.pozna(hl));
  const s = Object.fromEntries(hl.map((n, i) => [n, i]));
  const data = radky.slice(iH + 1).filter((r) => r.length >= hl.length - 2 && r.some((b) => b.trim()));
  const out = data.map((r) => f.radek(r, s)).filter((x) => x.datum && x.castka !== null && x.castka !== 0);
  if (!out.length) throw new Error('V souboru nejsou žádné platby.');
  const jine = out.filter((x) => x.mena && x.mena !== 'CZK');
  if (jine.length) throw new Error('Soubor obsahuje platby v jiné měně než CZK (' + jine[0].mena + '). Ty zatím importovat neumím.');
  // nejnovější první (banky to tak dávají; pro jistotu seřadit stabilně podle data)
  const serazene = out.map((x, i) => ({ x, i })).sort((a, b) => (a.x.datum < b.x.datum ? 1 : a.x.datum > b.x.datum ? -1 : a.i - b.i)).map((y) => y.x);
  const posledni = serazene.find((x) => x.zustatek !== null);
  return {
    banka: f.banka, cisloUctu: f.cisloUctu(data, s), radky: serazene,
    od: serazene[serazene.length - 1].datum, do: serazene[0].datum,
    zustatek: posledni ? posledni.zustatek : null, zustatekDatum: posledni ? posledni.datum : null
  };
}

/** Kategorie banky → kategorie aplikace (jen když ji uživatel v seznamu má, jinak Ostatní). */
const MAPA_KATEGORII = [
  [/potravin|supermarket|jídlo/i, ['Jídlo']],
  [/restaura|kavár|fast ?food/i, ['Restaurace a kavárny']],
  [/tankov|pohonn|auto|servis/i, ['Auto (tankování, servis)', 'Auto', 'Doprava']],
  [/doprav|jízdenk|mhd|taxi/i, ['Doprava']],
  [/oblečen|obuv|móda/i, ['Oblečení']],
  [/drogeri|kosmetik/i, ['Drogerie a kosmetika']],
  [/zdraví|lékárn|lékař/i, ['Zdraví']],
  [/tv|internet|telefon|mobil/i, ['Telefon a internet']],
  [/mazlíč|zvířat/i, ['Zvířata']],
  [/pojištěn/i, ['Pojištění']],
  [/spoření|investic/i, ['Investice']],
  [/sport/i, ['Sport a koníčky']],
  [/volný čas|zábav|kultur/i, ['Zábava']],
  [/cestován|dovolen|ubytován/i, ['Dovolená']],
  [/bydlen|energi|nájem/i, ['Bydlení']],
  [/domácnost|nákupy a služby/i, ['Domácnost']],
  [/děti|dítě/i, ['Děti']],
  [/vzdělán|škol/i, ['Vzdělání']],
  [/poplat/i, ['Poplatky']],
  [/předplat/i, ['Předplatné']],
  [/dárk/i, ['Dárky']]
];
export function kategorieZBanky(kategorieBanky, seznam) {
  const mam = (k) => seznam.find((x) => norm(x) === norm(k));
  const primo = mam(kategorieBanky);
  if (primo) return primo;
  for (const [re, kandidati] of MAPA_KATEGORII) if (re.test(kategorieBanky || '')) for (const k of kandidati) { const m = mam(k); if (m) return m; }
  return mam('Ostatní') || seznam[seznam.length - 1] || 'Ostatní';
}

/** Číslo účtu uložené u účtu aplikace (sloupec napojeni ve tvaru „csv:číslo/kód“). */
export const cisloZNapojeni = (u) => (/^csv:(.+)$/.exec(String(u && u.napojeni || '')) || [])[1] || '';
const bezNul = (c) => String(c || '').replace(/\s/g, '').replace(/^0+/, '').replace(/-0+/, '-');
export const stejneCislo = (a, b) => !!a && !!b && bezNul(a) === bezNul(b);

const denMesice = (d) => rozloz(d)[2];
const blizkyDen = (a, b) => { const r = Math.abs(a - b); return Math.min(r, 31 - r) <= 3; };

/**
 * Návrh importu: co se uloží a co je předem odškrtnuté a proč.
 * vstup: { exp (z prectiExportBanky), ucetId, pohyby, trvale, ucty, cfg, kategorie[], kategoriePrijmu[] }
 * vrací { polozky: [{ i, datum, popis, castka (kladná), typ, kategorie, vybrano, duvod, txId, ... }], navrhyTrvalych: [...] }
 */
export function navrhImportu({ exp, ucetId = '', pohyby = [], trvale = [], ucty = [], cfg = {}, kategorie = ['Ostatní'], kategoriePrijmu: katPrijmu = [] }) {
  const tx = new Set(pohyby.map((p) => p.banka_tx_id).filter(Boolean));
  const pouzite = new Set();
  const vlastni = ucty.filter((u) => u.id && u.id !== ucetId && cisloZNapojeni(u));
  const trv = trvale.filter((t) => t.aktivni !== false && (!t.ucet_id || !ucetId || t.ucet_id === ucetId) && Number(t.den) >= 1);
  const polozky = exp.radky.map((r, i) => {
    const prichozi = r.castka > 0;
    const c = Math.abs(r.castka);
    const p = { i, datum: r.datum, popis: r.popis, castka: c, prichozi, typ: prichozi ? 'Příjem' : 'Výdaj',
      kategorie: prichozi ? kategoriePrijmu({ ...r, castka: c }, pohyby, cfg, katPrijmu) : kategorieZBanky(r.kategorieBanky, kategorie), vybrano: true, duvod: '', txId: r.txId,
      protistrana: r.protistrana, protiucet: r.protiucet, operace: r.operace, kategorieBanky: r.kategorieBanky, trvalyPrikaz: r.trvalyPrikaz, ucetCil: '' };
    if (r.txId && tx.has(r.txId)) return { ...p, vybrano: false, duvod: 'už naimportováno' };
    // investice ČSOB Drobné: drobné aplikace odečítá po kouskách (modul Fondy), platba by se počítala dvakrát
    const dr = nastaveniDrobnych(cfg);
    if (dr && !prichozi && /drobn/i.test(r.operace || '') && r.datum >= dr.od) return { ...p, vybrano: false, duvod: 'ČSOB Drobné (počítá se samo v modulu Fondy)' };
    // ručně zapsaná stejná platba (stejná částka a směr; příjem ±1 den, výdaj ±5 dní – karta se zaúčtuje později)
    //   (banka má datum zaúčtování, to bývá stejné nebo pozdější než den platby); bere se nejbližší
    const rozdil = (x) => (new Date(r.datum) - new Date(x.datum)) / 864e5;
    const rucni = pohyby.filter((x) => !pouzite.has(x.id) && !x.banka_tx_id && Math.abs(Number(x.castka) || 0) === c
      && (x.typ === 'Příjem') === prichozi && x.typ !== 'Na spořicí' && (!x.ucet_id || !ucetId || x.ucet_id === ucetId)
      && rozdil(x) >= -1 && rozdil(x) <= (prichozi ? 1 : 5))
      .sort((x, y) => Math.abs(rozdil(x)) - Math.abs(rozdil(y)))[0];
    if (rucni) { pouzite.add(rucni.id); return { ...p, vybrano: false, duvod: 'už zapsané ručně' }; }
    // převod mezi vlastními účty
    const vl = r.protiucet && vlastni.find((u) => stejneCislo(cisloZNapojeni(u), r.protiucet));
    if (vl) {
      if (!prichozi && ucetId && ucetId === cfg.ucet_vyplaty && vl.id === cfg.ucet_sporici) return { ...p, typ: 'Na spořicí', kategorie: '', ucetCil: vl.id, duvod: 'převod na spořicí' };
      return { ...p, vybrano: false, duvod: 'převod mezi tvými účty (' + vl.nazev + ')' };
    }
    // trvalá platba, kterou aplikace počítá sama
    const t = trv.find((x) => Math.abs(Number(x.castka) || 0) === c && (x.typ === 'Příjem') === prichozi && blizkyDen(Number(x.den), denMesice(r.datum)) && platiOd(x, r.datum));
    if (t) return { ...p, vybrano: false, duvod: 'trvalá platba „' + t.nazev + '“ (počítá se sama)' };
    return p;
  });
  return { polozky, navrhyTrvalych: navrhniTrvale(polozky, trv) };
}

/**
 * Návrh trvalých plateb: odchozí trvalý příkaz nebo inkaso, nebo stejná protistrana a částka ve 2 a více měsících.
 * Nenavrhuje to, co už jako trvalou platbu má.
 */
export function navrhniTrvale(polozky, trv = []) {
  const skupiny = new Map();
  for (const p of polozky) {
    if (p.prichozi || p.duvod.startsWith('trvalá') || p.duvod.startsWith('převod') || p.typ === 'Na spořicí') continue;
    const klic = norm(p.trvalyPrikaz || p.protistrana || p.protiucet) + '|' + p.castka;
    if (klic.startsWith('|')) continue;
    if (!skupiny.has(klic)) skupiny.set(klic, []);
    skupiny.get(klic).push(p);
  }
  const out = [];
  for (const [klic, ps] of skupiny) {
    const mesice = new Set(ps.map((p) => p.datum.slice(0, 7)));
    const prikaz = ps.some((p) => p.trvalyPrikaz || /trval|inkaso/i.test(p.operace));
    if (!prikaz && mesice.size < 2) continue;
    const p = ps[0];
    if (trv.some((t) => Math.abs(Number(t.castka) || 0) === p.castka && blizkyDen(Number(t.den), denMesice(p.datum)))) continue;
    out.push({ klic, nazev: p.trvalyPrikaz || p.protistrana || p.popis, castka: p.castka, den: denMesice(p.datum), kategorie: p.kategorie, od: ps.map((x) => x.datum).sort()[0],
      polozky: ps.map((x) => x.i), vybrano: false });
  }
  return out;
}

/**
 * Řádky k zápisu. vybrane: { polozky: [{ i, vybrano, typ, kategorie }], trvale: [klic,...] }.
 * Platby patřící k přijatým návrhům trvalých se nezapíšou (trvalá platba se počítá sama).
 */
export function radkyKZapisu({ navrh, ucetId, stavZBanky, exp, cas }) {
  const zTrvalych = new Set(navrh.navrhyTrvalych.filter((t) => t.vybrano).flatMap((t) => t.polozky));
  const pohyby = navrh.polozky.filter((p) => p.vybrano && !zTrvalych.has(p.i)).map((p) => ({
    datum: p.datum, popis: p.popis, castka: p.castka, typ: p.typ, kategorie: jeVydaj(p.typ) ? (p.kategorie || 'Ostatní') : p.typ === 'Příjem' ? (p.kategorie || 'Ostatní příjmy') : '',
    ucet_id: p.typ === 'Na spořicí' ? (p.ucetCil || '') : ucetId, zdroj: 'banka', banka_tx_id: p.txId || '', zapsano: cas
  })).reverse();
  const trvale = navrh.navrhyTrvalych.filter((t) => t.vybrano).map((t) => ({
    den: t.den, nazev: t.nazev, castka: t.castka, kategorie: t.kategorie || '', ucet_id: ucetId, na_ucet_id: '', typ: 'Výdaj', aktivni: true, poznamka: 'z importu banky', od: t.od || ''
  }));
  const stav = stavZBanky && exp.zustatek !== null ? { datum: exp.zustatekDatum, ucet_id: ucetId, zustatek: exp.zustatek, zdroj: 'import banky' } : null;
  return { pohyby, trvale, stav };
}
