/* Měsíční přehled útrat. Čisté funkce bez DOM a bez tabulky. */
import { hraniceObdobi, datumVObdobi, klicObdobi, kalendarVyplat, jeVyplata, jeHlavniVyplata, platiOd } from './obdobi.js';

const VYPLATA = 'Výplata';
import { pridejDny } from './datumy.js';
import { doplnekBezneho } from './zustatky.js';

const soucet = (arr) => arr.reduce((s, x) => s + (Number(x.castka) || 0), 0);

/** Jak pohyb mění zůstatek spořicího účtu. */
export function zmenaSporiciho(typ, castka) {
  const c = Math.abs(Number(castka) || 0);
  if (typ === 'Na spořicí') return c;
  if (typ === 'Ze spořicího' || typ === 'Převod ze spořicího') return -c;
  return 0;
}
/** Řazení seznamu plateb: nejnovější datum nahoře, při stejném datu později zapsaná nahoře (bez času zápisu dole). */
export const novejsiNahore = (a, c) => (a.datum < c.datum ? 1 : a.datum > c.datum ? -1
  : String(a.zapsano || '') < String(c.zapsano || '') ? 1 : String(a.zapsano || '') > String(c.zapsano || '') ? -1 : 0);

/** Je pohyb útrata? (Výdaj z běžného i výdaj placený ze spořicího.) */
export const jeVydaj = (typ) => typ === 'Výdaj' || typ === 'Ze spořicího';

/**
 * Trvalé platby, které jdou z výplaty v daném období (bez příjmů), s datem a stavem odešlo / čeká.
 * ucetVyplaty: id účtu, na který chodí výplata; prázdné = všechny trvalé platby.
 */
export function trvaleVObdobi({ trvale, klic, vyplataDen, dnes, ucetVyplaty }) {
  const aktualni = klicObdobi(dnes, vyplataDen);
  return trvale
    .filter((x) => x.aktivni !== false && x.typ !== 'Příjem' && (!ucetVyplaty || !x.ucet_id || x.ucet_id === ucetVyplaty))
    .map((x) => {
      const d = datumVObdobi(Number(x.den) || 0, klic, vyplataDen);
      return { ...x, datum: d, odeslo: d ? d <= dnes : klic < aktualni };
    })
    .filter((x) => platiOd(x, x.datum || hraniceObdobi(klic, vyplataDen).konec))
    .sort((a, b) => (a.datum || '9') < (b.datum || '9') ? -1 : (a.datum || '9') > (b.datum || '9') ? 1 : 0);
}

/**
 * Běžný účet (účet výplaty) během období jen z pohybů: začne zůstatkem den před výplatou
 * (zustatekBezneho, záporný se bere jako 0), přičítá příjmy a převody ze spořicího, odečítá výdaje,
 * převody na spořicí a trvalé platby, které už odešly. Když by na konci dne byl pod v.beznyMinimum (jinak 0), chybějící
 * částka se „dorovná ze spořicího“. Vrací { dorovnano, konec } (konec = kolik na běžném zůstalo).
 */
function simulaceBezneho(v, b, poh, trv, odhadVyplaty, trvPrijmy = []) {
  const ucet = v.ucetVyplaty || '';
  const zBezneho = (id) => !ucet || !id || id === ucet;
  const doDne = b.konec < v.dnes ? b.konec : v.dnes;
  const zmeny = [];
  // nezapsaná výplata (odhad) přijde první den období, stejně jako se počítá do příjmů
  if (odhadVyplaty && b.zacatek <= doDne) zmeny.push([b.zacatek, odhadVyplaty]);
  for (const p of poh) {
    if (p.datum > doDne) continue;
    const c = Math.abs(Number(p.castka) || 0);
    if (p.typ === 'Příjem' && zBezneho(p.ucet_id)) zmeny.push([p.datum, c]);
    else if (p.typ === 'Výdaj' && zBezneho(p.ucet_id)) zmeny.push([p.datum, -c]);
    else if (p.typ === 'Na spořicí') zmeny.push([p.datum, -c]);
    else if (p.typ === 'Převod ze spořicího') zmeny.push([p.datum, c]);
  }
  trv.filter((x) => x.datum && x.datum <= doDne).forEach((x) => zmeny.push([x.datum, -Math.abs(Number(x.castka) || 0)]));
  // trvalé příjmy na účet výplaty (kromě samotné výplaty a těch, které už jsou zapsané jako pohyb)
  trvPrijmy.filter((t) => !t.zapsano && (!ucet || t.ucet_id === ucet) && t.datum && t.datum <= doDne)
    .forEach((t) => zmeny.push([t.datum, Math.abs(Number(t.castka) || 0)]));
  zmeny.sort((a, c) => (a[0] < c[0] ? -1 : a[0] > c[0] ? 1 : c[1] - a[1]));
  const start = typeof v.zustatekBezneho === 'function' ? Number(v.zustatekBezneho(pridejDny(b.zacatek, -1))) || 0 : 0;
  const min = Number(v.beznyMinimum) || 0;
  let z = Math.max(0, start), dorovnano = 0, odchozi = 0;
  zmeny.forEach(([d, c], i) => {
    z += c;
    if (c < 0) odchozi -= c;
    if (i === zmeny.length - 1 || zmeny[i + 1][0] !== d) {
      const dop = doplnekBezneho(z, odchozi, min);
      dorovnano += dop; z += dop; odchozi = 0;
    }
  });
  return { dorovnano, konec: z };
}

/**
 * Trvalé příjmy období (kromě výplaty): s datem, stavem přišlo / čeká a příznakem zapsano,
 * když je v období už zapsaný stejný příjem (stejná částka, ±3 dny) – ten se pak počítá jen jako pohyb.
 */
export function trvalePrijmyVObdobi({ trvale, klic, vyplataDen, dnes, ucetVyplaty, vyplataOcekavana, pohyby = [] }) {
  const pouzite = new Set();
  return (trvale || [])
    .filter((t) => t.aktivni !== false && t.typ === 'Příjem' && (!ucetVyplaty || !t.ucet_id || t.ucet_id === ucetVyplaty)
      && !jeVyplata({ typ: 'Příjem', datum: 'x', popis: t.nazev, castka: t.castka, kategorie: /^Výplata/.test(t.kategorie || '') ? t.kategorie : '' }, vyplataOcekavana))
    .map((t) => {
      const datum = datumVObdobi(Number(t.den) || 0, klic, vyplataDen);
      const c = Math.abs(Number(t.castka) || 0);
      const p = datum && pohyby.find((x) => !pouzite.has(x) && x.typ === 'Příjem' && Math.abs(Number(x.castka) || 0) === c
        && Math.abs((new Date(x.datum) - new Date(datum)) / 864e5) <= 3);
      if (p) pouzite.add(p);
      return { ...t, castka: c, datum, prislo: datum ? datum <= dnes : false, zapsano: !!p, kategorie: t.kategorie || 'Ostatní příjmy' };
    })
    .filter((t) => platiOd(t, t.datum || hraniceObdobi(klic, vyplataDen).konec))
    .sort((a, c) => (a.datum || '9') < (c.datum || '9') ? -1 : 1);
}

/**
 * Souhrn období od výplaty do výplaty.
 * vstup: { klic, vyplataDen (číslo nebo kalendář výplat), dnes, trvale[], pohyby[], ucetVyplaty, vyplataOcekavana, zustatekBezneho }
 * zustatekBezneho(datum) → zůstatek účtu výplaty k datu (nebo null) – odkud začíná běžný účet v období.
 * zbyvaPoVsech = příjmy − všechny trvalé platby období (mění se jen se změnou trvalých plateb);
 * zbyva = příjmy − všechny trvalé (i čekající) − ostatní výdaje. Převody na/ze spořicího se neodečítají.
 * naSporiciZObdobi = převody na spořicí − platby ze spořicího − dorovnání běžného účtu (viz simulaceBezneho);
 *   když je běžný většinou na nule, vyjde zhruba zbyva + trvalé, které ještě čekají.
 */
export function souhrnObdobi(v) {
  v = { ...v, vyplataDen: kalendarVyplat(v.vyplataDen, v.pohyby, v.vyplataOcekavana) };
  const b = hraniceObdobi(v.klic, v.vyplataDen);
  const trv = v.trvale ? trvaleVObdobi(v) : [];
  const pohVse = (v.pohyby || []).filter((p) => p.datum && p.datum >= b.zacatek && p.datum <= b.konec)
    .sort(novejsiNahore);
  // investice ČSOB Drobné z výpisu se nepočítá (drobné jsou odečtené po kouskách jako drobne)
  const poh = v.vynechat ? pohVse.filter((p) => !v.vynechat(p)) : pohVse;
  const drobne = (v.drobne || []).filter((d) => d.datum >= b.zacatek && d.datum <= b.konec);
  const drobneSoucet = Math.round(drobne.reduce((t, d) => t + d.odlozeno, 0) * 100) / 100;
  let prijmy = soucet(poh.filter((p) => p.typ === 'Příjem'));
  const vyplata = poh.filter((p) => jeHlavniVyplata(p, v.vyplataOcekavana)).sort((a, c) => (a.datum < c.datum ? -1 : 1))[0] || null;
  // hlavní výplata a další výplaty (druhá práce): co v období ještě nepřišlo, počítá se odhadem
  const bezKat = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const vyplaty = [{ nazev: VYPLATA, kategorie: VYPLATA, ocekavana: Number(v.vyplataOcekavana) || 0, hlavni: true },
    ...(v.dalsiVyplaty || []).map((d) => ({ nazev: d.kategorie, kategorie: d.kategorie, ocekavana: Number(d.castka) || 0, hlavni: false }))]
    .map((x) => {
      const zapsane = poh.filter((p) => (x.hlavni ? jeHlavniVyplata(p, v.vyplataOcekavana) : p.typ === 'Příjem' && bezKat(p.kategorie) === bezKat(x.kategorie)));
      const odhad = !zapsane.length && x.ocekavana > 0;
      return { ...x, zapsano: soucet(zapsane), odhad, castka: odhad ? x.ocekavana : soucet(zapsane) };
    });
  const odhadCastka = soucet(vyplaty.filter((x) => x.odhad));
  const odhad = !vyplata && vyplaty[0].odhad;
  prijmy += odhadCastka;
  // výplata zvlášť (i ostatní příjmy s kategorií „Výplata…“), ostatní příjmy podle kategorií
  const vyplataSoucet = soucet(poh.filter((p) => jeVyplata(p, v.vyplataOcekavana))) + odhadCastka;
  // trvalé příjmy (např. pravidelně od někoho) se počítají celé za období, stejně jako trvalé výdaje;
  // když je stejný příjem už zapsaný jako pohyb, počítá se jen ten pohyb
  const trvPrijmy = v.trvale ? trvalePrijmyVObdobi({ ...v, pohyby: poh }) : [];
  const trvPrijmySoucet = soucet(trvPrijmy.filter((t) => !t.zapsano));
  prijmy += trvPrijmySoucet;
  const jinePrijmy = prijmy - vyplataSoucet;
  const kp = {};
  poh.filter((p) => p.typ === 'Příjem' && !jeVyplata(p, v.vyplataOcekavana)).forEach((p) => { const k = p.kategorie || 'Ostatní příjmy'; kp[k] = (kp[k] || 0) + (Number(p.castka) || 0); });
  trvPrijmy.filter((t) => !t.zapsano).forEach((t) => { kp[t.kategorie] = (kp[t.kategorie] || 0) + t.castka; });
  const prijmyKategorie = Object.entries(kp).map(([nazev, castka]) => ({ nazev, castka })).sort((a, c) => c.castka - a.castka);
  const trvSoucet = soucet(trv);
  const trvOdeslo = soucet(trv.filter((x) => x.odeslo));
  const vydaje = soucet(poh.filter((p) => jeVydaj(p.typ))) + drobneSoucet;
  const naSporici = soucet(poh.filter((p) => p.typ === 'Na spořicí'));
  const zeSporiciho = soucet(poh.filter((p) => p.typ === 'Ze spořicího' || p.typ === 'Převod ze spořicího'));
  const kategorie = {};
  const pridej = (k, c) => { k = k || 'Ostatní'; kategorie[k] = (kategorie[k] || 0) + (Number(c) || 0); };
  trv.forEach((x) => pridej(x.kategorie, x.castka));
  poh.filter((p) => jeVydaj(p.typ)).forEach((p) => pridej(p.kategorie, p.castka));
  if (drobneSoucet) pridej(v.kategorieDrobnych || 'Drobné do fondu', drobneSoucet);
  const zbyvaPoVsech = prijmy - trvSoucet;
  const zbyva = prijmy - trvSoucet - vydaje;
  // Kolik na spořicím přibylo: převody na spořicí − platby ze spořicího − dorovnání běžného účtu.
  // Dorovnání se tu počítá jen z pohybů období (běžný od zůstatku před výplatou, po dnech, mínus
  // se vezme ze spořicího), takže nezávisí na tom, kdy byl naposled zadán stav účtu.
  const bezny = simulaceBezneho(v, b, [...poh, ...drobne.map((d) => ({ datum: d.datum, typ: 'Výdaj', ucet_id: d.ucet_id, castka: d.odlozeno }))], trv, odhadCastka, trvPrijmy);
  // výplaty zapsané s kategorií „Výplata – …“, která už v Nastavení není (např. přejmenovaná)
  const zname = new Set(vyplaty.map((x) => bezKat(x.kategorie)));
  poh.filter((p) => jeVyplata(p, v.vyplataOcekavana) && !jeHlavniVyplata(p, v.vyplataOcekavana) && !zname.has(bezKat(p.kategorie))).forEach((p) => {
    const x = vyplaty.find((y) => bezKat(y.kategorie) === bezKat(p.kategorie));
    if (x) { x.castka += Number(p.castka) || 0; x.zapsano += Number(p.castka) || 0; }
    else vyplaty.push({ nazev: p.kategorie, kategorie: p.kategorie, ocekavana: 0, hlavni: false, zapsano: Number(p.castka) || 0, odhad: false, castka: Number(p.castka) || 0 });
  });
  const dorovnano = bezny.dorovnano;
  const naSporiciZObdobi = naSporici - zeSporiciho - dorovnano;
  return {
    hranice: b, trvale: trv, pohyby: pohVse, drobne, drobneSoucet, prijmy, odhad, vyplata, trvSoucet, trvOdeslo, trvCeka: trvSoucet - trvOdeslo, vydaje, naSporici, zeSporiciho, dorovnano,
    naBeznem: bezny.konec, vyplataSoucet, vyplaty: vyplaty.filter((x) => x.castka || x.hlavni), odhadVyplat: odhadCastka, jinePrijmy, prijmyKategorie, trvalePrijmy: trvPrijmy, trvPrijmySoucet,
    zbyva, zbyvaPoVsech, naSporiciZObdobi,
    uzavrene: b.konec < v.dnes, aktualni: b.zacatek <= v.dnes && v.dnes <= b.konec,
    kategorie: Object.entries(kategorie).map(([nazev, castka]) => ({ nazev, castka })).sort((a, c) => c.castka - a.castka)
  };
}
