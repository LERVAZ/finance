/* Zápis → Import z banky: nahrání CSV exportu, náhled a uložení vybraných plateb.
   Soubor se čte jen tady v prohlížeči. Do tabulky se nic nezapíše, dokud uživatel neklikne Uložit a nepotvrdí. */
import { html, karta } from '../html.js';
import { kc, datum, datumKratce } from '../texty.js';
import { casZapisu } from '../schema.js';
import { prectiExportBanky, navrhImportu, radkyKZapisu, cisloZNapojeni, stejneCislo } from '../vypocty/import-banky.js';

const NOVY = 'novy';
const plateb = (n) => n + (n === 1 ? ' platbu' : n > 1 && n < 5 ? ' platby' : ' plateb');

/** Dekóduje soubor: UTF-8, a když to nejde, Windows-1250 (starší exporty bank). */
async function textSouboru(soubor) {
  const buf = await soubor.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1250').decode(buf); }
}

const uctyAplikace = (ctx) => (ctx.store && ctx.store.maTabulku('ucty') ? ctx.data('ucty').filter((u) => u.id && u.aktivni !== false) : []);

/** Výchozí účet: podle zapamatovaného čísla účtu, jinak jediný účet té banky, jinak nový (když žádný není). */
function vychoziUcet(ctx, exp) {
  const ucty = uctyAplikace(ctx);
  const podleCisla = ucty.find((u) => stejneCislo(cisloZNapojeni(u), exp.cisloUctu));
  if (podleCisla) return podleCisla.id;
  const banky = ucty.filter((u) => String(u.banka || '').trim().toLocaleLowerCase('cs') === exp.banka.toLocaleLowerCase('cs'));
  if (banky.length === 1 && !cisloZNapojeni(banky[0])) return banky[0].id;
  return ucty.length ? '' : NOVY;
}

function prepocitej(ctx) {
  const s = ctx.ui.ib;
  s.navrh = navrhImportu({ exp: s.exp, ucetId: s.ucet === NOVY ? '' : s.ucet, pohyby: ctx.data('pohyby'),
    trvale: ctx.zapnuto('trvale') ? ctx.data('trvale_platby') : [], ucty: uctyAplikace(ctx), cfg: ctx.cfgVypocty(), kategorie: ctx.kategorie(), kategoriePrijmu: ctx.kategoriePrijmu() });
}

function pocty(s) {
  const zTrvalych = new Set(s.navrh.navrhyTrvalych.filter((t) => t.vybrano).flatMap((t) => t.polozky));
  const p = s.navrh.polozky.filter((x) => x.vybrano && !zTrvalych.has(x.i)).length;
  const t = s.navrh.navrhyTrvalych.filter((x) => x.vybrano).length;
  return { p, t };
}
const textTlacitka = (s) => { const { p, t } = pocty(s); return 'Uložit ' + plateb(p) + (t ? ' a ' + t + ' trval' + (t === 1 ? 'ou platbu' : t < 5 ? 'é platby' : 'ých plateb') : ''); };

function vyberSouboru() {
  return html`<section class="card c-teal"><h2>Import z banky</h2>
    <p class="muted small">Nahraj export pohybů z internetového bankovnictví (soubor CSV). Soubor se přečte jen tady v zařízení a nikam se neposílá. Než se cokoli uloží, uvidíš náhled a vybereš, co zapsat.</p>
    <div class="field"><label for="ibSoubor">Soubor z banky (CSV)</label><input id="ibSoubor" type="file" accept=".csv,text/csv,text/plain" data-zmena="ib.soubor"></div>
    <div class="note">Zatím umím <b>ČSOB</b>: na počítači internetové bankovnictví → pohyby na účtu → vyber období → Export → CSV.</div></section>`;
}

const volbyPrijmu = (ctx, k) => { const l = ctx.kategoriePrijmu(); return k && !l.includes(k) ? [...l, k] : l; };
const normPopis = (t) => String(t || '').trim().toLocaleLowerCase('cs');

function radekNahledu(ctx, s, p, zTrvalych) {
  const sporici = ctx.cfg.ucet_sporici && s.ucet && s.ucet !== NOVY && s.ucet === ctx.cfg.ucet_vyplaty;
  const typy = p.prichozi ? [] : ['Výdaj', ...(sporici || p.typ === 'Na spořicí' ? ['Na spořicí'] : [])];
  const vTrvale = zTrvalych.has(p.i);
  return html`<div class="ib-radek ${p.vybrano && !vTrvale ? '' : 'off'}" data-i="${p.i}">
    <label class="ib-ch"><input type="checkbox" data-zmena="ib.vyber" data-i="${p.i}" ${p.vybrano ? 'checked' : ''} aria-label="Zapsat ${p.popis}"></label>
    <span class="d">${datumKratce(p.datum)}</span>
    <span class="n">${p.popis || p.operace}${p.duvod ? html`<span class="note">${p.duvod}</span>` : ''}${vTrvale ? html`<span class="note">uloží se jako trvalá platba</span>` : ''}</span>
    <span class="a ${p.prichozi ? 'pos' : 'neg'}">${p.prichozi ? '+' : '−'}${kc(p.castka)}</span>
    <span class="ib-volby">
      ${typy.length > 1 ? html`<select data-zmena="ib.typ" data-i="${p.i}" aria-label="Typ">${typy.map((t) => html`<option ${t === p.typ ? 'selected' : ''}>${t}</option>`)}</select>` : ''}
      ${p.prichozi ? html`<select class="ib-prijem" data-zmena="ib.kat" data-i="${p.i}" aria-label="Druh příjmu">${volbyPrijmu(ctx, p.kategorie).map((k) => html`<option ${k === p.kategorie ? 'selected' : ''}>${k}</option>`)}</select>` : html`<select data-zmena="ib.kat" data-i="${p.i}" aria-label="Kategorie" ${p.typ === 'Na spořicí' ? 'disabled' : ''}>${ctx.kategorie().map((k) => html`<option ${k === p.kategorie ? 'selected' : ''}>${k}</option>`)}</select>`}
    </span></div>`;
}

function nahled(ctx) {
  const s = ctx.ui.ib;
  const { exp, navrh } = s;
  const ucty = uctyAplikace(ctx);
  const muzeUcty = ctx.store && ctx.store.maTabulku('ucty');
  const zTrvalych = new Set(navrh.navrhyTrvalych.filter((t) => t.vybrano).flatMap((t) => t.polozky));
  const odskrtnute = navrh.polozky.filter((p) => !p.vybrano).length;
  return html`<form class="card c-teal" data-akce="ib.ulozit" autocomplete="off">
    <div class="chead"><h2>Import z banky – náhled</h2><button type="button" class="btn2 slim" data-akce="ib.zrusit">Zrušit</button></div>
    <div class="muted small">${s.soubor} · ${exp.banka}${exp.cisloUctu ? ' · účet ' + exp.cisloUctu : ''} · ${datum(exp.od)} – ${datum(exp.do)} · ${navrh.polozky.length} plateb
      ${exp.zustatek !== null ? html` · zůstatek k ${datum(exp.zustatekDatum)} <b class="num">${kc(exp.zustatek)}</b>` : ''}</div>
    ${muzeUcty ? html`<div class="form">
      <div class="field"><label for="ibUcet">Účet v aplikaci</label><select id="ibUcet" name="ucet" data-zmena="ib.ucet">
        ${s.ucet ? '' : html`<option value="" selected>— vyber účet —</option>`}
        ${ucty.map((u) => html`<option value="${u.id}" ${u.id === s.ucet ? 'selected' : ''}>${u.banka} – ${u.nazev}</option>`)}
        <option value="${NOVY}" ${s.ucet === NOVY ? 'selected' : ''}>+ Založit nový účet</option></select></div>
      ${s.ucet === NOVY ? html`<div class="field"><label for="ibBanka">Banka</label><input id="ibBanka" name="banka" required value="${s.novy.banka}" data-zmena="ib.novy"></div>
        <div class="field"><label for="ibNazev">Název účtu</label><input id="ibNazev" name="nazev" required value="${s.novy.nazev}" data-zmena="ib.novy"></div>
        ${ctx.cfg.ucet_vyplaty ? '' : html`<label class="check"><input type="checkbox" name="vyplata" ${s.novy.vyplata ? 'checked' : ''} data-zmena="ib.novy"> Na tento účet mi chodí výplata</label>`}` : ''}
    </div>` : html`<p class="note">Modul Účty je vypnutý – platby se uloží bez účtu a zůstatek se neuloží.</p>`}
    ${muzeUcty && exp.zustatek !== null ? html`<label class="check"><input type="checkbox" name="stav" ${s.stav ? 'checked' : ''} data-zmena="ib.stav">
      Uložit zůstatek z banky ${kc(exp.zustatek)} k ${datum(exp.zustatekDatum)} jako stav účtu (od něj se dál počítá)</label>` : ''}
    ${navrh.navrhyTrvalych.length && ctx.zapnuto('trvale') ? html`<h3>Návrh trvalých plateb</h3>
      <div class="muted small">Tyhle platby vypadají jako pravidelné. Když je zaškrtneš, uloží se jako trvalé platby (aplikace je pak počítá každý měsíc sama) a jednotlivé platby z exportu se nezapíšou, aby se nepočítaly dvakrát.</div>
      ${navrh.navrhyTrvalych.map((t, j) => html`<label class="check"><input type="checkbox" data-zmena="ib.trvala" data-j="${j}" ${t.vybrano ? 'checked' : ''}>
        ${t.nazev} · ${kc(t.castka)} · každého ${t.den}.${t.kategorie ? ' · ' + t.kategorie : ''}</label>`)}` : ''}
    <h3>Platby</h3>
    <div class="muted small">Zaškrtnuté se zapíšou. ${odskrtnute ? 'Předem odškrtnuté jsou ty, které už v aplikaci máš nebo by se počítaly dvakrát (důvod je u nich). ' : ''}Typ a kategorii můžeš změnit. U příjmů vyber, jestli je to <b>Výplata</b> (od zaměstnavatele), nebo jiný příjem – stejný příjem v dalších měsících se přepne s ním.
      <button type="button" class="linkbtn" data-akce="ib.vse" data-hodnota="1">zaškrtnout vše</button> · <button type="button" class="linkbtn" data-akce="ib.vse" data-hodnota="">odškrtnout vše</button></div>
    <div class="mlist ib-seznam">${navrh.polozky.map((p) => radekNahledu(ctx, s, p, zTrvalych))}</div>
    <div class="formbar"><span class="muted small">Před uložením se ještě zeptám.</span><span class="spacer"></span>
      <button type="submit" id="ibUlozit">${textTlacitka(s)}</button></div>
  </form>`;
}

export function zapisImportu(ctx) {
  return ctx.ui.ib && ctx.ui.ib.exp ? nahled(ctx) : vyberSouboru();
}

const polozka = (ctx, el) => ctx.ui.ib.navrh.polozky[Number(el.dataset.i)];
function obnovRadek(ctx, i) {
  const s = ctx.ui.ib;
  const zTrvalych = new Set(s.navrh.navrhyTrvalych.filter((t) => t.vybrano).flatMap((t) => t.polozky));
  const p = s.navrh.polozky[i];
  const r = document.querySelector('.ib-radek[data-i="' + i + '"]');
  if (r) r.classList.toggle('off', !p.vybrano || zTrvalych.has(i));
  const b = document.getElementById('ibUlozit');
  if (b) b.textContent = textTlacitka(s);
}

export const importAkce = {
  'ib.soubor': async (ctx, el) => {
    const soubor = el.files && el.files[0];
    if (!soubor) return false;
    if (soubor.size > 5 * 1024 * 1024) throw new Error('Soubor je moc velký (víc než 5 MB). Vyber v bance kratší období.');
    const exp = prectiExportBanky(await textSouboru(soubor));
    const s = ctx.ui.ib = { soubor: soubor.name, exp, ucet: '', stav: true, novy: { banka: exp.banka, nazev: 'Běžný účet', vyplata: !ctx.cfg.ucet_vyplaty }, navrh: null };
    s.ucet = vychoziUcet(ctx, exp);
    prepocitej(ctx);
  },
  'ib.zrusit': (ctx) => { ctx.ui.ib = null; },
  'ib.ucet': (ctx, el) => { ctx.ui.ib.ucet = el.value; prepocitej(ctx); },
  'ib.novy': (ctx, el) => { const n = ctx.ui.ib.novy; n[el.name] = el.type === 'checkbox' ? el.checked : el.value; return false; },
  'ib.stav': (ctx, el) => { ctx.ui.ib.stav = el.checked; return false; },
  'ib.vyber': (ctx, el) => { const p = polozka(ctx, el); p.vybrano = el.checked; obnovRadek(ctx, p.i); return false; },
  'ib.kat': (ctx, el) => {
    const p = polozka(ctx, el);
    p.kategorie = el.value;
    if (!p.prichozi) return false;
    // stejný příjem (stejný popis) v dalších měsících dostane stejný druh – typicky výplata od zaměstnavatele
    const n = normPopis(p.popis);
    const dalsi = n ? ctx.ui.ib.navrh.polozky.filter((x) => x !== p && x.prichozi && normPopis(x.popis) === n && x.kategorie !== p.kategorie) : [];
    dalsi.forEach((x) => { x.kategorie = p.kategorie; });
    return dalsi.length ? undefined : false;
  },
  'ib.typ': (ctx, el) => {
    const p = polozka(ctx, el);
    p.typ = el.value;
    p.ucetCil = p.typ === 'Na spořicí' ? ctx.cfg.ucet_sporici || '' : '';
    const k = el.parentNode.querySelector('[data-zmena="ib.kat"]'); if (k) k.disabled = p.typ === 'Na spořicí';
    return false;
  },
  'ib.trvala': (ctx, el) => { ctx.ui.ib.navrh.navrhyTrvalych[Number(el.dataset.j)].vybrano = el.checked; },
  'ib.vse': (ctx, el) => { ctx.ui.ib.navrh.polozky.forEach((p) => { p.vybrano = !!el.dataset.hodnota; }); },
  'ib.ulozit': async (ctx, el, f) => {
    const s = ctx.ui.ib;
    if (!s || !s.navrh) return;
    const muzeUcty = ctx.store.maTabulku('ucty');
    if (muzeUcty && !s.ucet) throw new Error('Vyber účet v aplikaci, kam platby patří (nebo založ nový).');
    if (s.ucet === NOVY && (!s.novy.banka.trim() || !s.novy.nazev.trim())) throw new Error('Vyplň banku a název nového účtu.');
    const { p, t } = pocty(s);
    const stavText = muzeUcty && s.stav && s.exp.zustatek !== null ? ', zůstatek ' + kc(s.exp.zustatek) + ' k ' + datum(s.exp.zustatekDatum) : '';
    if (!p && !t && !stavText) throw new Error('Není nic vybráno k uložení.');
    const kam = s.ucet === NOVY ? 'nový účet ' + s.novy.banka.trim() + ' – ' + s.novy.nazev.trim() : (uctyAplikace(ctx).find((u) => u.id === s.ucet) || { nazev: '' }).nazev;
    if (!ctx.potvrd('Zapsat do tabulky ' + plateb(p) + (t ? ', ' + t + ' trvalé platby' : '') + stavText + (kam ? ' (' + kam + ')' : '') + '?')) return false;
    let ucetId = muzeUcty ? s.ucet : '';
    if (s.ucet === NOVY) {
      const u = await ctx.store.pridej('ucty', { banka: s.novy.banka.trim(), nazev: s.novy.nazev.trim(), typ: 'bezny',
        napojeni: s.exp.cisloUctu ? 'csv:' + s.exp.cisloUctu : 'rucne', poradi: ctx.data('ucty').length + 1, aktivni: true });
      ucetId = u.id;
      if (s.novy.vyplata && !ctx.cfg.ucet_vyplaty) await ctx.store.nastav('ucet_vyplaty', u.id);
    } else if (ucetId && s.exp.cisloUctu) {
      // zapamatovat číslo účtu pro příští import (jen když tam nic jiného není)
      const u = ctx.data('ucty').find((x) => x.id === ucetId);
      if (u && !cisloZNapojeni(u) && (!u.napojeni || u.napojeni === 'rucne')) await ctx.store.uprav('ucty', ucetId, { napojeni: 'csv:' + s.exp.cisloUctu });
    }
    const cas = casZapisu();
    const R = radkyKZapisu({ navrh: s.navrh, ucetId, stavZBanky: muzeUcty && s.stav, exp: s.exp, cas });
    if (R.pohyby.length) await ctx.store.pridejVice('pohyby', R.pohyby);
    if (R.trvale.length && ctx.store.maTabulku('trvale_platby')) await ctx.store.pridejVice('trvale_platby', R.trvale);
    // stav až po platbách: platby téhož dne jsou v zůstatku z banky už započtené
    if (R.stav) await ctx.store.pridej('stavy', { ...R.stav, zapsano: casZapisu(new Date(Date.now() + 1000)) });
    ctx.ui.ib = null;
    ctx.zprava('Uloženo: ' + plateb(R.pohyby.length) + (R.trvale.length ? ', ' + R.trvale.length + ' trvalé platby' : '') + (R.stav ? ' a zůstatek účtu' : '') + '.');
  }
};
