/* Rozbor útrat za libovolné období: kolik šlo do které kategorie a které platby to byly. Čisté funkce bez DOM. */
import { hraniceObdobi, platiOd } from './obdobi.js';
import { pridejDny, pridejMesice } from './datumy.js';
import { dnyMezi } from './zustatky.js';
import { jeVydaj } from './utraty.js';

export const TRVALE = 'Trvalé platby';

/** Rychlé volby období pro rozbor. */
export const VOLBY_ROZSAHU = [
  ['obdobi', 'Toto období (od výplaty)'],
  ['minule', 'Minulé období'],
  ['3m', 'Poslední 3 měsíce'],
  ['12m', 'Posledních 12 měsíců'],
  ['rok', 'Tento rok'],
  ['vlastni', 'Vlastní období…']
];

/**
 * Od–do pro zvolenou volbu. vyplataDen = číslo nebo kalendář výplat, aktualniKlic = klíč aktuálního období.
 * U vlastního období se použije od / do (prohozené, když jsou obráceně; chybějící = začátek období / dnes).
 */
export function rozsahUtrat(volba, { dnes, vyplataDen, aktualniKlic, od = '', doDatum = '' }) {
  const obd = (klic) => { const b = hraniceObdobi(klic, vyplataDen); return { od: b.zacatek, do: b.konec }; };
  switch (volba) {
    case 'minule': return obd(pridejMesice(aktualniKlic + '-01', -1).slice(0, 7));
    case '3m': return { od: pridejDny(pridejMesice(dnes, -3), 1), do: dnes };
    case '12m': return { od: pridejDny(pridejMesice(dnes, -12), 1), do: dnes };
    case 'rok': return { od: dnes.slice(0, 4) + '-01-01', do: dnes };
    case 'vlastni': {
      let a = od || obd(aktualniKlic).od, b = doDatum || dnes;
      if (a > b) [a, b] = [b, a];
      return { od: a, do: b };
    }
    default: return obd(aktualniKlic);
  }
}

/**
 * Výdaje v období od–do (včetně) podle kategorií.
 * trvale = trvalé platby (null = modul vypnutý); počítají se ty z účtu výplaty (jako v Útratách) v den, kdy odešly (nejpozději dnes),
 * všechny dohromady jako jedna položka „Trvalé platby“. Převody a příjmy se nepočítají.
 * kategorie = vybraná kategorie → vrací i její platby (nejnovější nahoře).
 */
export function utratyZaRozsah({ pohyby = [], trvale = null, od, doDatum, dnes, ucetVyplaty = '', kategorie = '' }) {
  const vydaje = pohyby.filter((p) => jeVydaj(p.typ) && p.datum && p.datum >= od && p.datum <= doDatum)
    .map((p) => ({ id: p.id, datum: p.datum, popis: p.popis || p.typ, castka: Math.abs(Number(p.castka) || 0), kategorie: p.kategorie || 'Ostatní', typ: p.typ }));
  const konecTrvalych = doDatum < dnes ? doDatum : dnes;
  const trv = [];
  for (const t of trvale || []) {
    if (t.aktivni === false || t.typ === 'Příjem' || !(Number(t.den) >= 1)) continue;
    if (ucetVyplaty && t.ucet_id && t.ucet_id !== ucetVyplaty) continue;
    dnyMezi(Number(t.den), pridejDny(od, -1), konecTrvalych).filter((d) => platiOd(t, d))
      .forEach((d) => trv.push({ datum: d, popis: t.nazev, castka: Math.abs(Number(t.castka) || 0), kategorie: TRVALE, trvala: true }));
  }
  const sum = new Map();
  for (const x of [...vydaje, ...trv]) sum.set(x.kategorie, (sum.get(x.kategorie) || 0) + x.castka);
  const celkem = [...sum.values()].reduce((s, c) => s + c, 0);
  const polozky = [...sum.entries()].filter(([, c]) => c > 0).map(([nazev, castka]) => ({ nazev, castka, podil: celkem ? castka / celkem : 0 }))
    .sort((a, b) => b.castka - a.castka);
  const platby = kategorie ? [...vydaje, ...trv].filter((x) => x.kategorie === kategorie)
    .sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.castka - a.castka)) : [];
  return { od, do: doDatum, celkem, polozky, platby, pocet: vydaje.length };
}
