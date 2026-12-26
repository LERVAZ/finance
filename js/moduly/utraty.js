/* Modul Útraty za měsíc: období od výplaty do výplaty, výdaje, převody na/ze spořicího, kolik zbývá. */
import { html, raw, karta, dlazdice, trida } from '../html.js';
import { kc, sk, cislo, datum, datumKratce, precti, MESICE, TYPY_POHYBU, NOVA_KATEGORIE, VYPLATA, pridejKategorii } from '../texty.js';
import { seznamObdobi, klicObdobi, kalendarVyplat } from '../vypocty/obdobi.js';
import { jeVydaj, novejsiNahore } from '../vypocty/utraty.js';
import { jeVyplata } from '../vypocty/obdobi.js';
import { sloupce, cv, kolac } from '../grafy.js';
import { rozsahUtrat, utratyZaRozsah, VOLBY_ROZSAHU } from '../vypocty/rozbor.js';
import { vykresliDlazdice } from '../rozlozeni.js';
import { pridejMesice, pridejDny } from '../vypocty/datumy.js';
import { zapisImportu, importAkce } from './import-banky.js';

const predchoziKlic = (klic) => pridejMesice(klic + '-01', -1).slice(0, 7);

/** Popisek hlavního čísla podle stavu období. */
function popisZbyva(C) {
  if (C.aktualni) return 'Zbývá z výplaty teď';
  if (C.uzavrene) return C.zbyva >= 0 ? 'Zbylo z výplaty' : 'Utraceno navíc';
  return 'Zbude z výplaty (plán)';
}
const zaObdobi = (C) => (C.aktualni ? 'od výplaty' : 'za období');

/**
 * Dvě velká čísla vedle sebe: výsledek předchozího období a zbývá z výplaty ve vybraném období.
 * P = předchozí období, C = vybrané (na Přehledu aktuální).
 */
function dveCisla(ctx, P, C, nadpisMinule = 'Minulé období') {
  const minule = P.zbyva >= 0 ? 'zbylo' : 'utraceno navíc';
  const pBezDat = !P.pohyby.length;
  const otevreny = ctx.ui.rozpis || '';
  return html`<div class="dve-cisla">
    ${pBezDat ? html`<div class="dc"><span class="l">${nadpisMinule}</span>
      <span class="v muted">nejsou data</span>
      <span class="p">${P.hranice.popisek}</span>
      <span class="p">Za toto období nejsou zapsané žádné platby.</span></div>`
    : html`<button type="button" class="dc dc-klik ${otevreny === 'P' ? 'on' : ''}" data-akce="utraty.rozpis" data-hodnota="P" aria-expanded="${String(otevreny === 'P')}"><span class="l">${nadpisMinule} · ${minule} ›</span>
      <span class="v num ${trida(P.zbyva)}">${sk(P.zbyva)}</span>
      <span class="p">${P.hranice.popisek}${P.odhad ? ' · výplata odhadem' : ''}</span>
      ${radekSporiciho(ctx, P, 'za období')}</button>`}
    <button type="button" class="dc dc-klik hl ${otevreny === 'C' ? 'on' : ''}" data-akce="utraty.rozpis" data-hodnota="C" aria-expanded="${String(otevreny === 'C')}"><span class="l">${popisZbyva(C)} ›</span>
      <span class="v num ${trida(C.zbyva)}">${sk(C.zbyva)}${C.odhadVyplat ? html` <span class="small muted">odhad</span>` : ''}</span>
      <span class="p">${C.hranice.popisek}</span>
      ${ctx.zapnuto('trvale') && C.trvale.length ? html`<span class="p">po všech trvalých platbách <b class="num ${trida(C.zbyvaPoVsech)}">${sk(C.zbyvaPoVsech)}</b>${C.trvCeka > 0 ? html` <span class="muted">(z toho ještě čeká −${kc(C.trvCeka)})</span>` : ''}</span>` : ''}
      ${radekSporiciho(ctx, C, zaObdobi(C))}</button>
  </div>
  ${otevreny === 'P' && !pBezDat ? rozpisObdobi(ctx, P, nadpisMinule) : otevreny === 'C' ? rozpisObdobi(ctx, C, popisZbyva(C)) : ''}`;
}

/** „na spořicí přibylo“ / „ze spořicího ubylo“ – jen když je nastavený spořicí účet. */
function radekSporiciho(ctx, X, kdy) {
  if (!ctx.cfg.ucet_sporici) return '';
  const n = Math.round(X.naSporiciZObdobi);
  return n >= 0
    ? html`<span class="p">na spořicí přibylo ${kdy} <b class="num ${trida(n)}">${sk(n)}</b></span>`
    : html`<span class="p">ze spořicího ubylo ${kdy} <b class="num neg">${kc(-n)}</b></span>`;
}

/** Rozpis, jak vzniklo „zbylo / zbývá“: příjmy − trvalé − ostatní výdaje. */
function rozpisObdobi(ctx, X, nadpis) {
  const r = (popis, castka, znak, pozn) => html`<div class="mrow"><span class="n">${popis}${pozn ? html`<span class="note">${pozn}</span>` : ''}</span>
    <span class="a ${castka ? (znak === '+' ? 'pos' : 'neg') : ''}">${castka ? znak : ''}${kc(castka)}</span></div>`;
  return html`<div class="rozpis-obdobi">
    <div class="chead"><h3>${nadpis} · ${X.hranice.popisek}</h3><button type="button" class="linkbtn" data-akce="utraty.rozpis" data-hodnota="">zavřít</button></div>
    <div class="mlist">
      ${(X.vyplaty && X.vyplaty.length > 1 ? X.vyplaty : [{ nazev: 'Výplata', castka: X.vyplataSoucet, odhad: X.odhad }])
        .map((v) => r(v.nazev, v.castka, '+', v.odhad ? 'odhad – výplata zatím není zapsaná' : ''))}
      ${X.jinePrijmy ? r('Další příjmy', X.jinePrijmy, '+', X.prijmyKategorie.map((k) => k.nazev).join(', ')) : ''}
      ${ctx.zapnuto('trvale') ? r('Trvalé platby', X.trvSoucet, '−', X.trvCeka > 0 ? 'z toho ještě čeká ' + kc(X.trvCeka) : '') : ''}
      ${r('Ostatní výdaje', X.vydaje, '−', '')}
      <div class="mrow soucet"><span class="n"><b>= ${X.zbyva >= 0 ? (X.aktualni ? 'zbývá' : 'zbylo') : 'utraceno navíc'}</b></span><span class="a num ${trida(X.zbyva)}"><b>${sk(X.zbyva)}</b></span></div>
    </div>
    ${ctx.ui.tab === 'utraty' && X.hranice.klic === (ctx.ui.obdobi || ctx.aktualniKlic) ? ''
    : html`<div class="formbar"><span class="spacer"></span><button type="button" class="btn2 slim" data-akce="utraty.otevritObdobi" data-hodnota="${X.hranice.klic}">Otevřít období v Útratách</button></div>`}
  </div>`;
}

const BARVY = ['var(--c-blue)', 'var(--c-teal)', 'var(--c-green)', 'var(--c-purple)', 'var(--c-amber)', 'var(--c-red)', '#E879A6', '#8FA3B8'];
const znak = (typ) => (TYPY_POHYBU.find((t) => t.id === typ) || { znak: '−' }).znak;

/** Řádek platby. Klepnutím se otevře úprava (kategorie, popis, částka…, i smazání). */
function radekPohybu(x) {
  const vydaj = jeVydaj(x.typ);
  const stitek = vydaj ? (x.kategorie || 'Ostatní') + (x.typ === 'Ze spořicího' ? ' · ze spořicího' : '')
    : x.typ === 'Příjem' ? (x.kategorie || 'příjem') : x.typ.toLowerCase();
  return html`<button type="button" class="mrow rowbtn" data-akce="utraty.upravit" data-id="${x.id}" aria-label="Upravit ${x.popis || x.typ}"><span class="d">${datumKratce(x.datum)}</span>
    <span class="n">${x.popis || x.typ} <span class="st ${vydaj ? 'st-dopln' : 'st-src'}">${stitek}</span>${x.zdroj === 'banka' ? html` <span class="st st-src">banka</span>` : ''}
      ${x.poznamka ? html`<span class="note">${x.poznamka}</span>` : ''}</span>
    <span class="a ${x.typ === 'Příjem' ? 'pos' : vydaj ? 'neg' : ''}">${znak(x.typ)}${kc(x.castka)}</span></button>`;
}

/** Kategorie pro typ platby: výdaje / příjmy / žádné (převody). */
const kategorieProTyp = (ctx, typ) => (jeVydaj(typ) ? ctx.kategorie() : typ === 'Příjem' ? ctx.kategoriePrijmu() : []);
export function volbyKategorii(seznam, vybrana) {
  const s = vybrana && !seznam.includes(vybrana) && vybrana !== NOVA_KATEGORIE ? [...seznam, vybrana] : seznam;
  return html`${s.map((k) => html`<option value="${k}" ${k === vybrana ? 'selected' : ''}>${k}</option>`)}${s.length ? html`<option value="${NOVA_KATEGORIE}">+ Nová kategorie…</option>` : ''}`;
}

/** Pohyby období i s trvalými příjmy, které už přišly (a nejsou zapsané jako pohyb), nejnovější nahoře. Jen pro seznam, do součtů se nepřidává nic. */
export function pohybySTrvalymi(C) {
  const trv = (C.trvalePrijmy || []).filter((t) => t.prislo && !t.zapsano).map((t) => ({ ...t, trvaly: true }));
  return [...C.pohyby, ...trv].sort(novejsiNahore);
}
const radekTrvalehoPrijmu = (x) => html`<button type="button" class="mrow rowbtn" data-akce="prejdi" data-tab="zapis" data-sub="trvale" aria-label="Trvalý příjem ${x.nazev}"><span class="d">${datumKratce(x.datum)}</span>
    <span class="n">${x.nazev} <span class="st st-src">trvalý příjem</span></span>
    <span class="a pos">+${kc(x.castka)}</span></button>`;

/** Detail dlaždice v Útratách: seznam příjmů / výdajů / trvalých plateb období. */
function detailDlazdice(ctx, C, druh) {
  const vypl = (p) => jeVyplata(p, ctx.vyplataCastka());
  if (druh === 'trvale') return html`<div class="mlist">${C.trvale.map((x) => html`<button type="button" class="mrow rowbtn ${x.odeslo ? 'done' : ''}" data-akce="prejdi" data-tab="zapis" data-sub="trvale">
      <span class="d">${x.datum ? datumKratce(x.datum) : 'měs.'}</span><span class="n">${x.nazev} <span class="st ${x.odeslo ? 'st-ok' : 'st-blizi'}">${x.odeslo ? 'odešlo' : 'čeká'}</span></span>
      <span class="a">−${kc(x.castka)}</span></button>`)}</div>`;
  const seznam = C.pohyby.filter((p) => (druh === 'vyplata' ? vypl(p) : druh === 'prijmy' ? p.typ === 'Příjem' && !vypl(p) : jeVydaj(p.typ)));
  const trvP = druh === 'prijmy' ? (C.trvalePrijmy || []).filter((t) => !t.zapsano) : [];
  const odhady = druh === 'vyplata' ? (C.vyplaty || []).filter((x) => x.odhad) : [];
  if (odhady.length) return html`<div class="mlist">${odhady.map((x) => html`<button type="button" class="mrow rowbtn" data-akce="utraty.zapsatVyplatu" data-hodnota="${x.kategorie}">
      <span class="d">čeká</span><span class="n">${x.nazev} <span class="st st-blizi">odhad</span><span class="note">zatím nezapsaná – klepnutím ji zapíšeš</span></span>
      <span class="a pos">+${kc(x.castka)}</span></button>`)}${seznam.map((x) => radekPohybu(x))}</div>`;
  return html`${druh === 'prijmy' && C.prijmyKategorie.length > 1 ? html`<div class="hbars">${C.prijmyKategorie.map((k) => html`<div class="hbar"><span>${k.nazev}</span>
      <span class="track"><div style="width:${(k.castka / C.prijmyKategorie[0].castka * 100).toFixed(1)}%;background:var(--green)"></div></span><span class="num r">${kc(k.castka)}</span></div>`)}</div>` : ''}
    ${trvP.length ? html`<h3>Trvalé příjmy</h3><div class="mlist">${trvP.map((x) => html`<button type="button" class="mrow rowbtn" data-akce="prejdi" data-tab="zapis" data-sub="trvale">
      <span class="d">${x.datum ? datumKratce(x.datum) : 'měs.'}</span><span class="n">${x.nazev} <span class="st ${x.prislo ? 'st-ok' : 'st-blizi'}">${x.prislo ? 'přišlo' : 'čeká'}</span><span class="note">${x.kategorie}</span></span>
      <span class="a pos">+${kc(x.castka)}</span></button>`)}</div>${seznam.length ? html`<h3>Zapsané příjmy</h3>` : ''}` : ''}
    ${seznam.length || !trvP.length ? html`<div class="mlist">${seznam.length ? seznam.map((x) => radekPohybu(x)) : html`<div class="muted small" style="padding:8px 0">${druh === 'vyplata' && C.odhad ? 'Výplata zatím není zapsaná – počítá se odhadem.' : 'V tomto období nic.'}</div>`}</div>` : ''}`;
}
const dlazdiceKlik = (ctx, id, popis, hodnota, barva) => html`<button type="button" class="mtile mtile-klik ${ctx.ui.utrDetail === id ? 'on' : ''}" data-akce="utraty.detail" data-hodnota="${id}" aria-pressed="${String(ctx.ui.utrDetail === id)}">
  <span class="l">${popis}</span><span class="v" style="color:${barva || 'var(--ink)'}">${hodnota}</span></button>`;
const NAZVY_DETAILU = { vyplata: 'Výplata', prijmy: 'Další příjmy', trvale: 'Trvalé platby', vydaje: 'Ostatní výdaje' };

function zalozka(ctx) {
  const aktualni = ctx.aktualniKlic;
  const klic = ctx.ui.obdobi || aktualni;
  const C = ctx.obdobi(klic);
  const sporici = ctx.cfg.ucet_sporici ? ctx.uctyPrehled().find((u) => u.id === ctx.cfg.ucet_sporici) : null;
  const moznosti = seznamObdobi(aktualni, 12, 1);
  const vyber = html`<label class="sr-only" for="mPer">Období</label><select id="mPer" class="ut-obdobi" data-zmena="utraty.obdobi">${moznosti.map((k) => {
      const [y, m] = k.split('-').map(Number);
      return html`<option value="${k}" ${k === klic ? 'selected' : ''}>${MESICE[m - 1]} ${y}${k === aktualni ? ' (aktuální)' : ''}</option>`;
    })}</select>
    <button type="button" class="slim" data-akce="prejdi" data-tab="zapis" data-sub="platba">+ Zapsat platbu</button>`;
  const dl = [];
  const P = ctx.obdobi(predchoziKlic(klic));
  dl.push({ id: 'souhrn', nazev: 'Měsíční přehled', barva: 'teal', poradi: 10,
    souhrn: { hodnota: sk(C.zbyva), trida: trida(C.zbyva), pod: popisZbyva(C).toLowerCase() + ' · ' + C.hranice.popisek },
    html: karta('teal', 'Měsíční přehled', html`<div class="muted small">Od výplaty do výplaty · ${C.hranice.popisek}</div>
    ${dveCisla(ctx, P, C, 'Předchozí období')}
    <div class="mtiles">
      ${dlazdiceKlik(ctx, 'vyplata', (C.vyplaty || []).length > 1 ? 'Výplaty' : 'Výplata', raw(kc(C.vyplataSoucet) + (C.odhadVyplat ? ' <span class="small muted">odhad</span>' : '')), 'var(--green)')}
      ${C.jinePrijmy ? dlazdiceKlik(ctx, 'prijmy', 'Další příjmy', '+' + kc(C.jinePrijmy), 'var(--green)') : ''}
      ${ctx.zapnuto('trvale') ? dlazdiceKlik(ctx, 'trvale', C.trvCeka ? 'Trvalé odešly (z ' + kc(C.trvSoucet) + ')' : 'Trvalé platby odešly', '−' + kc(C.trvOdeslo)) : ''}
      ${dlazdiceKlik(ctx, 'vydaje', 'Ostatní výdaje', '−' + kc(C.vydaje), C.vydaje ? 'var(--red)' : '')}
      ${sporici ? dlazdice(sporici.nazev + ' teď', kc(sporici.zustatek), 'var(--c-blue)') : ''}
    </div>
    ${NAZVY_DETAILU[ctx.ui.utrDetail] && (ctx.ui.utrDetail !== 'prijmy' || C.jinePrijmy) && (ctx.ui.utrDetail !== 'trvale' || ctx.zapnuto('trvale')) ? html`<div class="utr-detail">
      <h3>${NAZVY_DETAILU[ctx.ui.utrDetail]} <button type="button" class="linkbtn small" data-akce="utraty.detail" data-hodnota="${ctx.ui.utrDetail}">zavřít</button></h3>
      ${detailDlazdice(ctx, C, ctx.ui.utrDetail)}<div class="note">Klepnutím na platbu ji upravíš.</div></div>` : ''}
    <div class="small muted">${ctx.cfg.ucet_sporici ? html`Na spořicí převedeno ${kc(C.naSporici)}, zpět ze spořicího ${kc(C.zeSporiciho + C.dorovnano)}${C.dorovnano ? ' (z toho dorovnání běžného účtu ' + kc(C.dorovnano) + ')' : ''}. Převody se jako útrata nepočítají.
      ${Math.round(C.naBeznem) > 0 ? html` Na běžném účtu ${C.uzavrene ? 'z období zůstalo' : 'teď zůstává'} ${kc(C.naBeznem)} (nepřevedeno na spořicí).` : ''}` : ''}
      ${C.odhad ? html` · <button type="button" class="linkbtn" data-akce="utraty.zapsatVyplatu">zapsat skutečnou výplatu</button>` : ''}</div>`) });
  if (ctx.zapnuto('trvale')) {
    const odeslo = C.trvale.filter((x) => x.odeslo).length;
    dl.push({ id: 'trvale', nazev: 'Trvalé platby', barva: 'amber', poradi: 20,
      souhrn: { hodnota: '−' + kc(C.trvSoucet), pod: odeslo + ' z ' + C.trvale.length + ' odešlo' },
      html: karta('amber', 'Trvalé platby', html`<div class="mlist">${C.trvale.length ? C.trvale.map((x) => html`<div class="mrow ${x.odeslo ? 'done' : ''}">
          <span class="d">${x.datum ? datumKratce(x.datum) : 'měs.'}</span><span class="n">${x.nazev}${x.poznamka ? html`<span class="note">${x.poznamka}</span>` : ''}</span>
          <span class="a">−${kc(x.castka)}</span><span class="st ${x.odeslo ? 'st-ok' : 'st-blizi'}">${x.odeslo ? 'odešlo' : 'čeká'}</span></div>`)
        : html`<div class="muted small">Žádné trvalé platby z výplaty.</div>`}</div>`, html`<span class="num">−${kc(C.trvSoucet)}</span>`) });
  }
  const vsePohyby = pohybySTrvalymi(C);
  dl.push({ id: 'pohyby', nazev: 'Další platby a převody', barva: 'red', poradi: 30,
    souhrn: { hodnota: '−' + kc(C.vydaje), trida: C.vydaje ? 'neg' : '', pod: vsePohyby.length + (vsePohyby.length === 1 ? ' pohyb' : vsePohyby.length < 5 && vsePohyby.length ? ' pohyby' : ' pohybů') },
    html: karta('red', 'Další platby a převody', html`<div class="mlist">${vsePohyby.length ? vsePohyby.map((x) => (x.trvaly ? radekTrvalehoPrijmu(x) : radekPohybu(x))) : html`<div class="muted small" style="padding:10px 0">Zatím nic.</div>`}</div>`) });
  if (C.kategorie.length) {
    dl.push({ id: 'kategorie', nazev: 'Kam šly peníze', barva: 'purple', poradi: 40,
      souhrn: { hodnota: kc(C.kategorie[0].castka), pod: 'nejvíc: ' + C.kategorie[0].nazev },
      html: karta('purple', 'Kam šly peníze', html`<div class="hbars">${C.kategorie.map((c, i) => html`<div class="hbar"><span>${c.nazev}</span>
      <span class="track"><div style="width:${(c.castka / C.kategorie[0].castka * 100).toFixed(1)}%;background:${BARVY[i % BARVY.length]}"></div></span><span class="num r">${kc(c.castka)}</span></div>`)}</div>`) });
  }
  const R = rozbor(ctx);
  dl.push({ id: 'rozbor', nazev: 'Za co jsem utratil', barva: 'purple', poradi: 45,
    souhrn: { hodnota: kc(R.U.celkem), pod: R.U.polozky.length ? 'nejvíc: ' + R.U.polozky[0].nazev : 'zatím žádné výdaje' },
    html: kartaRozboru(ctx, R) });
  return vykresliDlazdice(ctx, 'utraty', dl, { vedle: vyber });
}

/* ---------- Za co jsem utratil: koláč výdajů podle kategorií za zvolené období ---------- */
let posledniRozbor = null;

function rozbor(ctx) {
  const r = ctx.ui.rozbor || (ctx.ui.rozbor = { volba: 'obdobi', od: '', do: '', kat: '' });
  const rz = rozsahUtrat(r.volba, { dnes: ctx.dnes, vyplataDen: ctx.kalendar(), aktualniKlic: ctx.aktualniKlic, od: r.od, doDatum: r.do });
  const U = utratyZaRozsah({ pohyby: ctx.data('pohyby'), trvale: ctx.zapnuto('trvale') ? ctx.data('trvale_platby') : null,
    od: rz.od, doDatum: rz.do, dnes: ctx.dnes, ucetVyplaty: ctx.cfg.ucet_vyplaty || '', kategorie: r.kat });
  posledniRozbor = U;
  return { r, rz, U };
}

const pctText = (x) => (x * 100).toLocaleString('cs-CZ', { maximumFractionDigits: x < 0.1 ? 1 : 0 }) + ' %';
const plateb = (n) => n + (n === 1 ? ' platba' : n > 1 && n < 5 ? ' platby' : ' plateb');

function kartaRozboru(ctx, { r, rz, U }) {
  const nazvy = [...new Set([...U.polozky.map((p) => p.nazev), ...ctx.kategorie(), ...(r.kat ? [r.kat] : [])])];
  const barva = (nazev) => { const i = U.polozky.findIndex((p) => p.nazev === nazev); return i < 0 ? 'var(--line2)' : BARVY[i % BARVY.length]; };
  return karta('purple', 'Za co jsem utratil', html`
    <div class="form rozbor-volby">
      <div class="field"><label for="rzV">Období</label><select id="rzV" name="volba" data-zmena="utraty.rozbor">${VOLBY_ROZSAHU.map(([id, t]) => html`<option value="${id}" ${id === r.volba ? 'selected' : ''}>${t}</option>`)}</select></div>
      ${r.volba === 'vlastni' ? html`<div class="field"><label for="rzOd">Od</label><input id="rzOd" name="od" type="date" value="${rz.od}" data-zmena="utraty.rozbor"></div>
      <div class="field"><label for="rzDo">Do</label><input id="rzDo" name="do" type="date" value="${rz.do}" data-zmena="utraty.rozbor"></div>` : ''}
      <div class="field"><label for="rzK">Kategorie</label><select id="rzK" name="kat" data-zmena="utraty.rozbor"><option value="">Všechny kategorie</option>${nazvy.map((k) => html`<option value="${k}" ${k === r.kat ? 'selected' : ''}>${k}</option>`)}</select></div>
    </div>
    <div class="muted small">${datum(rz.od)} – ${datum(rz.do)} · výdaje celkem <b class="num">${kc(U.celkem)}</b>${U.pocet ? ' · ' + plateb(U.pocet) : ''}. Převody na spořicí se nepočítají.</div>
    ${U.polozky.length ? html`<div class="rozbor-obal"><div class="rozbor">
      <div class="donut"><canvas id="utrKolac" role="img" aria-label="Koláč výdajů podle kategorií"></canvas></div>
      <div class="rozbor-seznam">${U.polozky.map((p) => html`<button type="button" class="rozbor-radek ${p.nazev === r.kat ? 'on' : ''}" data-akce="utraty.rozborKat" data-hodnota="${p.nazev}" aria-pressed="${String(p.nazev === r.kat)}">
        <span class="tecka" style="background:${barva(p.nazev)}"></span><span class="n">${p.nazev}</span><span class="num">${kc(p.castka)}</span><span class="num muted p">${pctText(p.podil)}</span></button>`)}</div>
    </div></div>` : html`<p class="muted">V tomto období žádné výdaje.</p>`}
    ${r.kat ? html`<h3 class="rozbor-h">${r.kat} <span class="muted small">· ${plateb(U.platby.length)} · ${kc(U.platby.reduce((s, x) => s + x.castka, 0))}</span>
        <button type="button" class="linkbtn small" data-akce="utraty.rozborKat" data-hodnota="${r.kat}">zrušit výběr</button></h3>
      <div class="mlist">${U.platby.length ? U.platby.map((x) => {
        const obsah = html`<span class="d">${datumKratce(x.datum)}</span>
        <span class="n">${x.popis}${x.trvala ? html` <span class="st st-src">trvalá</span>` : x.typ === 'Ze spořicího' ? html` <span class="st st-dopln">ze spořicího</span>` : ''}</span>
        <span class="a neg">−${kc(x.castka)}</span>`;
        return x.trvala || !x.id ? html`<div class="mrow">${obsah}</div>` : html`<button type="button" class="mrow rowbtn" data-akce="utraty.upravit" data-id="${x.id}">${obsah}</button>`;
      }) : html`<div class="muted small" style="padding:8px 0">V tomto období v této kategorii nic.</div>`}</div>` : ''}`);
}

function kresliRozbor(ctx, C) {
  const el = document.getElementById('utrKolac');
  if (!el || !posledniRozbor || !posledniRozbor.polozky.length) return;
  kolac(C, el, posledniRozbor.polozky.map((p) => ({ nazev: p.nazev, hodnota: p.castka })), 'Výdaje', {
    legenda: false,
    onKlik: (p) => { const b = [...document.querySelectorAll('[data-akce="utraty.rozborKat"]')].find((x) => x.dataset.hodnota === p.nazev); if (b) b.click(); }
  });
}

/** Popisek a výchozí účet pole „účet“ podle typu platby. */
function ucetProTyp(ctx, typ) {
  if (typ === 'Na spořicí') return { l: 'Na spořicí účet', id: ctx.cfg.ucet_sporici || '' };
  if (typ === 'Převod ze spořicího') return { l: 'Ze spořicího účtu', id: ctx.cfg.ucet_sporici || '' };
  if (typ === 'Příjem') return { l: 'Na účet', id: ctx.cfg.ucet_vyplaty || '' };
  return { l: 'Z účtu', id: ctx.cfg.ucet_vyplaty || '' };
}

function zapisPlatby(ctx) {
  const ucty = ctx.zapnuto('ucty') ? ctx.data('ucty').filter((u) => u.aktivni !== false && u.id) : [];
  const posledni = [...ctx.data('pohyby')].sort(novejsiNahore).slice(0, 20);
  const upr = ctx.ui.uprava ? ctx.data('pohyby').find((x) => x.id === ctx.ui.uprava.id) : null;
  if (ctx.ui.uprava && !upr) ctx.ui.uprava = null;
  const p = upr || ctx.ui.predvyplnit || {};
  const typ = p.typ || 'Výdaj';
  const katSeznam = kategorieProTyp(ctx, typ);
  const katVybrana = p.kategorie || (typ === 'Příjem' && jeVyplata({ ...p, typ, datum: p.datum || ctx.dnes }, ctx.vyplataCastka()) ? VYPLATA : '');
  // vybraný účet: u úpravy ten z platby (i když je skrytý), jinak podle typu
  const ucetId = upr ? (p.ucet_id || '') : (p.ucet_id || ucetProTyp(ctx, typ).id);
  const uctyVolby = upr && p.ucet_id && !ucty.some((u) => u.id === p.ucet_id) ? [...ucty, ...ctx.data('ucty').filter((u) => u.id === p.ucet_id)] : ucty;
  return html`<form class="card c-teal" data-akce="${upr ? 'utraty.ulozitUpravu' : 'utraty.pridat'}" autocomplete="off">
    <h2>${upr ? 'Upravit platbu' : 'Nová platba nebo převod'}</h2>
    ${upr ? html`<input type="hidden" name="id" value="${upr.id}">` : ''}
    <div class="form5">
      <div class="field"><label for="pT">Typ</label><select id="pT" name="typ" data-zmena="utraty.typ">${TYPY_POHYBU.filter((t) => !t.zastarale || t.id === p.typ).map((t) => html`<option value="${t.id}" ${t.id === typ ? 'selected' : ''}>${t.popis}</option>`)}</select></div>
      <div class="field"><label for="pN">Za co</label><input id="pN" name="popis" value="${p.popis || ''}" placeholder="např. nákup, telefon…"></div>
      <div class="field"><label for="pA">Částka</label><input id="pA" name="castka" inputmode="decimal" required value="${p.castka ? cislo(p.castka) : ''}" placeholder="0"></div>
      <div class="field"><label for="pK">Kategorie</label><select id="pK" name="kategorie" data-zmena="utraty.kat" ${katSeznam.length ? '' : 'disabled'}
        data-vydaje="${JSON.stringify(ctx.kategorie())}" data-prijmy="${JSON.stringify(ctx.kategoriePrijmu())}">${volbyKategorii(katSeznam, katVybrana)}</select></div>
      <div class="field" id="pNovaPole" hidden><label for="pNova">Název nové kategorie</label><input id="pNova" name="nova_kategorie" maxlength="40" placeholder="např. Pes"></div>
      <div class="field"><label for="pD">Datum</label><input id="pD" name="datum" type="date" required value="${p.datum || ctx.dnes}"></div>
      ${uctyVolby.length ? html`<div class="field"><label for="pU">${ucetProTyp(ctx, typ).l}</label><select id="pU" name="ucet_id">${upr && !p.ucet_id ? html`<option value="" selected>— bez účtu —</option>` : ''}${uctyVolby.map((u) => html`<option value="${u.id}" ${u.id === ucetId ? 'selected' : ''}>${u.banka} – ${u.nazev}</option>`)}</select></div>` : ''}
      ${upr ? '' : html`<button type="submit">Přidat</button>`}
    </div>
    ${upr ? html`${upr.zdroj === 'banka' ? html`<div class="note">Platba je z importu banky. Úprava nevadí – při dalším importu se znovu nezapíše.</div>` : ''}
      <div class="formbar"><button type="button" class="btn2" data-akce="utraty.smazat" data-id="${upr.id}">Smazat</button><span class="spacer"></span>
        <button type="button" class="btn2" data-akce="utraty.zrusitUpravu">Zrušit</button><button type="submit">Uložit změny</button></div>`
    : ucty.length ? html`<div class="note">Zůstatky účtů se dopočítají samy od posledního stavu v Zápis → Stavy. Když by ${ctx.cfg.ucet_vyplaty ? 'běžný účet' : 'účet výplaty'} šel do mínusu, zbytek se vezme ze spořicího. Když chceš peníze ze spořicího převést sám, zvol „Převod ze spořicího“ – není to výdaj.</div>` : ''}
  </form>
  ${upr ? '' : html`<section class="card"><h2>Poslední pohyby</h2><div class="mlist">${posledni.length ? posledni.map((x) => radekPohybu(x)) : html`<div class="muted small">Zatím nic zapsaného.</div>`}</div>
    ${posledni.length ? html`<div class="note">Klepnutím na platbu ji upravíš nebo smažeš.</div>` : ''}</section>`}`;
}

/** Kategorie z formuláře; „+ Nová kategorie…“ ji rovnou přidá do seznamu (výdajů nebo příjmů). */
export async function kategorieZFormulare(ctx, f) {
  if (!jeVydaj(f.typ) && f.typ !== 'Příjem') return '';
  const prijem = f.typ === 'Příjem';
  if (f.kategorie !== NOVA_KATEGORIE) return f.kategorie || (prijem ? '' : 'Ostatní');
  const seznam = prijem ? ctx.kategoriePrijmu() : ctx.kategorie();
  const nazev = String(f.nova_kategorie || '').trim().replace(/\s+/g, ' ');
  const existujici = seznam.find((k) => k.toLocaleLowerCase('cs') === nazev.toLocaleLowerCase('cs'));
  if (existujici) return existujici;
  const novy = pridejKategorii(seznam, nazev);
  await ctx.store.nastav(prijem ? 'kategorie_prijmu' : 'kategorie', novy);
  return novy.find((k) => k.toLocaleLowerCase('cs') === nazev.toLocaleLowerCase('cs'));
}
function zpetZUpravy(ctx) {
  const z = ctx.ui.uprava && ctx.ui.uprava.zpet;
  ctx.ui.uprava = null;
  if (z && z !== 'zapis') ctx.prejdi(z);
}

function karty(ctx) {
  const C = ctx.obdobi(ctx.aktualniKlic);
  const P = ctx.obdobi(predchoziKlic(ctx.aktualniKlic));
  return [{ id: 'mesic', nazev: 'Výplata', barva: 'green', poradi: 20,
    souhrn: { hodnota: sk(C.zbyva), trida: trida(C.zbyva), pod: 'zbývá z výplaty · do ' + datumKratce(C.hranice.konec) },
    html: karta('green', 'Výplata', html`${dveCisla(ctx, P, C)}
    <div class="split"><span>${(C.vyplaty || []).length > 1 ? 'výplaty' : 'výplata'} <b class="num pos">${kc(C.vyplataSoucet)}</b>${C.odhadVyplat ? html` <span class="small muted">odhad</span>` : ''}</span>
      ${C.jinePrijmy ? html`<span>další příjmy <b class="num pos">+${kc(C.jinePrijmy)}</b></span>` : ''}
      <span>útraty <b class="num ${C.vydaje ? 'neg' : ''}">${C.vydaje ? '−' : ''}${kc(C.vydaje)}</b></span>
      ${ctx.zapnuto('trvale') ? html`<span>trvalé <b class="num">−${kc(C.trvSoucet)}</b></span>` : ''}</div>
    <div class="hbtns"><button type="button" class="btn2 slim" data-akce="prejdi" data-tab="utraty">Útraty za měsíc →</button>
      ${nabidnoutVyplatu(ctx, C) ? html`<button type="button" class="slim" data-akce="utraty.zapsatVyplatu">${C.odhad ? 'Zapsat výplatu' : 'Přišla výplata? Zapsat'}</button>` : ''}</div>`) }];
}

/** Nabídnout zápis výplaty: období běží jen na odhad, nebo se blíží další výplata (10 dní před výplatním dnem). */
function nabidnoutVyplatu(ctx, C) {
  if (C.odhad) return true;
  return ctx.dnes >= pridejDny(pridejDny(C.hranice.konec, 1), -10);
}

const akce = {
  'utraty.obdobi': (ctx, el) => { ctx.ui.obdobi = el.value; },
  'utraty.rozbor': (ctx, el) => {
    const r = ctx.ui.rozbor || (ctx.ui.rozbor = { volba: 'obdobi', od: '', do: '', kat: '' });
    if (el.name === 'volba' && el.value === 'vlastni' && r.volba !== 'vlastni') {
      // vlastní období začne od toho, co bylo vidět
      const rz = rozsahUtrat(r.volba, { dnes: ctx.dnes, vyplataDen: ctx.kalendar(), aktualniKlic: ctx.aktualniKlic });
      r.od = rz.od; r.do = rz.do;
    }
    if (['volba', 'od', 'do', 'kat'].includes(el.name)) r[el.name] = el.value;
  },
  'utraty.rozborKat': (ctx, el) => {
    const r = ctx.ui.rozbor || (ctx.ui.rozbor = { volba: 'obdobi', od: '', do: '', kat: '' });
    r.kat = r.kat === el.dataset.hodnota ? '' : el.dataset.hodnota;
  },
  'utraty.typ': (ctx, el) => {
    const k = el.form.querySelector('[name="kategorie"]');
    if (k) {
      const seznam = jeVydaj(el.value) ? JSON.parse(k.dataset.vydaje || '[]') : el.value === 'Příjem' ? JSON.parse(k.dataset.prijmy || '[]') : [];
      k.innerHTML = '';
      [...seznam.map((x) => [x, x]), ...(seznam.length ? [[NOVA_KATEGORIE, '+ Nová kategorie…']] : [])].forEach(([h, t]) => { const o = document.createElement('option'); o.value = h; o.textContent = t; k.appendChild(o); });
      k.disabled = !seznam.length;
      const n = el.form.querySelector('#pNovaPole'); if (n) n.hidden = true;
    }
    const u = el.form.querySelector('[name="ucet_id"]');
    if (u) { const v = ucetProTyp(ctx, el.value); if (v.id) u.value = v.id; const l = el.form.querySelector('label[for="pU"]'); if (l) l.textContent = v.l; }
    return false;
  },
  'utraty.kat': (ctx, el) => {
    const n = el.form.querySelector('#pNovaPole');
    if (n) { n.hidden = el.value !== NOVA_KATEGORIE; if (!n.hidden) n.querySelector('input').focus(); }
    return false;
  },
  'utraty.detail': (ctx, el) => { ctx.ui.utrDetail = ctx.ui.utrDetail === el.dataset.hodnota ? '' : el.dataset.hodnota; },
  'utraty.rozpis': (ctx, el) => { const h = el.dataset.hodnota || ''; ctx.ui.rozpis = ctx.ui.rozpis === h ? '' : h; },
  'utraty.otevritObdobi': (ctx, el) => {
    ctx.ui.rozpis = '';
    ctx.prejdi('utraty');
    ctx.ui.obdobi = el.dataset.hodnota;
  },
  'utraty.upravit': (ctx, el) => {
    const zpet = ctx.ui.tab;
    ctx.ui.predvyplnit = null;
    ctx.prejdi('zapis', 'platba');
    ctx.ui.uprava = { id: el.dataset.id, zpet };
  },
  'utraty.zrusitUpravu': (ctx) => { zpetZUpravy(ctx); },
  'utraty.zapsatVyplatu': (ctx, el) => {
    const klic = ctx.ui.obdobi || ctx.aktualniKlic;
    // u aktuálního období dnešek (výplata právě přišla a začne nové období), u starších začátek období
    const datum = klic === ctx.aktualniKlic ? ctx.dnes : ctx.obdobi(klic).hranice.zacatek;
    // další výplata (druhá práce): její kategorie a částka
    const dalsi = el && el.dataset && el.dataset.hodnota ? ctx.dalsiVyplaty().find((d) => d.kategorie === el.dataset.hodnota) : null;
    ctx.prejdi('zapis', 'platba');
    ctx.ui.predvyplnit = dalsi ? { typ: 'Příjem', popis: dalsi.nazev, kategorie: dalsi.kategorie, castka: dalsi.castka || '', datum: ctx.dnes }
      : { typ: 'Příjem', popis: 'Výplata', kategorie: VYPLATA, castka: ctx.vyplataCastka() || '', datum };
  },
  'utraty.pridat': async (ctx, el, f) => {
    const z = await platbaZFormulare(ctx, f);
    await ctx.store.pridej('pohyby', { ...z, zdroj: 'ručně' });
    ctx.ui.predvyplnit = null;
    // kalendář znovu i s novým pohybem (zapsaná výplata posune začátek období)
    ctx.ui.obdobi = klicObdobi(z.datum, kalendarVyplat(ctx.vyplataDen(), ctx.data('pohyby'), ctx.vyplataCastka()));
    ctx.zprava('Přidáno: ' + (z.popis || z.typ) + ' ' + kc(z.castka) + '.');
  },
  'utraty.ulozitUpravu': async (ctx, el, f) => {
    const stara = ctx.data('pohyby').find((x) => x.id === f.id);
    if (!stara) throw new Error('Platba už neexistuje.');
    const z = await platbaZFormulare(ctx, f);
    await ctx.store.uprav('pohyby', stara.id, z);
    ctx.zprava('Uloženo: ' + (z.popis || z.typ) + ' ' + kc(z.castka) + (z.kategorie ? ' · ' + z.kategorie : '') + '.');
    zpetZUpravy(ctx);
  },
  'utraty.smazat': async (ctx, el) => {
    const p = ctx.data('pohyby').find((x) => x.id === el.dataset.id);
    if (!p) return;
    if (!ctx.potvrd('Smazat „' + (p.popis || p.typ) + '“ ' + kc(p.castka) + ' z ' + datumKratce(p.datum) + '? Řádek se z tabulky odstraní.')) return false;
    await ctx.store.smaz('pohyby', p.id);
    ctx.zprava('Smazáno. Zůstatky účtů se přepočítaly.');
    if (ctx.ui.uprava && ctx.ui.uprava.id === p.id) zpetZUpravy(ctx);
  }
};

/** Přečte a ověří formulář platby (nová i úprava). */
async function platbaZFormulare(ctx, f) {
  const castka = precti(f.castka);
  if (castka === null || isNaN(castka) || !f.datum) throw new Error('Vyplň datum a částku.');
  if (f.typ === 'Ze spořicího' && !String(f.popis || '').trim()) throw new Error('U výdaje ze spořicího napiš, za co to bylo.');
  if (f.typ === 'Na spořicí' && f.ucet_id && f.ucet_id === ctx.cfg.ucet_vyplaty) throw new Error('Převod na spořicí: vyber spořicí účet, kam peníze jdou.');
  if (f.typ === 'Převod ze spořicího' && f.ucet_id && f.ucet_id === ctx.cfg.ucet_vyplaty) throw new Error('Převod ze spořicího: vyber spořicí účet, ze kterého peníze jdou.');
  if (f.kategorie === NOVA_KATEGORIE && !String(f.nova_kategorie || '').trim()) throw new Error('Napiš název nové kategorie.');
  const kategorie = await kategorieZFormulare(ctx, f);
  return { datum: f.datum, popis: String(f.popis || '').trim(), castka: Math.abs(castka), typ: f.typ, kategorie,
    ucet_id: f.ucet_id !== undefined ? f.ucet_id : ucetProTyp(ctx, f.typ).id };
}

export default {
  id: 'utraty',
  nazev: 'Útraty za měsíc',
  popis: 'Období od výplaty do výplaty: výdaje, převody na spořicí a kolik zbývá.',
  ikona: 'utraty',
  vychozi: true,
  tabulky: ['pohyby'],
  zalozka: { id: 'utraty', nazev: 'Útraty', titulek: 'Útraty za měsíc', ikona: 'utraty', poradi: 30, render: zalozka,
    potrebujeGraf: () => typeof document !== 'undefined' && !!document.getElementById('utrKolac'), poRenderu: kresliRozbor },
  zapis: [{ id: 'platba', nazev: 'Platby', poradi: 10, render: zapisPlatby }, { id: 'import', nazev: 'Import z banky', poradi: 15, render: zapisImportu }],
  karty,
  grafy: (ctx) => {
    if (!ctx.data('pohyby').length) return [];
    return [{ poradi: 40, id: 'gUtraty', nadpis: 'Útraty po měsících', pod: 'od výplaty do výplaty, posledních 12 období', barva: 'green',
      kresli: (C, el) => {
        const klice = seznamObdobi(ctx.aktualniKlic, 12, 0).reverse();
        const o = klice.map((k) => ctx.obdobi(k));
        const rady = [{ nazev: 'Ostatní výdaje', data: o.map((x) => x.vydaje), barva: cv('c-red') }];
        if (ctx.zapnuto('trvale')) rady.unshift({ nazev: 'Trvalé platby', data: o.map((x) => x.trvSoucet), barva: cv('c-blue') });
        sloupce(C, el, klice.map((k) => MESICE[Number(k.slice(5)) - 1].slice(0, 3) + ' ' + k.slice(2, 4)), rady, { skladany: true });
      } }];
  },
  akce: { ...akce, ...importAkce }
};
