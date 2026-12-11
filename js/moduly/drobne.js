/* Modul Fondy – ČSOB Drobné: fond s aktuální částkou, drobné ze zaokrouhlení plateb na 20 Kč
   („Střádá se X / 300 Kč“) a převody po 300 Kč do fondu. Výpočet je ve vypocty/drobne.js. */
import { html, karta } from '../html.js';
import { kc, datum, datumKratce, mesicRok } from '../texty.js';

const plateb = (n) => n + (n === 1 ? ' platba' : n >= 2 && n <= 4 ? ' platby' : ' plateb');
import { drobnePoMesicich, KROK, PRAH } from '../vypocty/drobne.js';
import { casZapisu } from '../schema.js';

const FOND_VYCHOZI = 'ČSOB Velmi opatrný zodpovědný';
const fondNazev = (ctx, v) => { const i = ctx.data('investice').find((x) => x.id === v.n.investice_id); return i ? i.nazev : 'Fond'; };
const bezneUcty = (ctx) => ctx.data('ucty').filter((u) => u.id && u.aktivni !== false && u.typ !== 'sporici');
const kc2 = (x) => { const n = Math.round((Number(x) || 0) * 100) / 100; return Number.isInteger(n) ? kc(n) : n.toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0Kč'; };

function strada(v) {
  const podil = Math.max(0, Math.min(1, v.nastradano / v.n.prah));
  return html`<div class="drobne-strada"><div class="split"><span class="muted">Střádá se</span><span class="num"><b>${kc2(v.nastradano)}</b> / ${kc(v.n.prah)}</span></div>
    <div class="bar" role="img" aria-label="Nastřádáno ${Math.round(podil * 100)} procent z ${v.n.prah} Kč"><div style="width:${(podil * 100).toFixed(1)}%"></div></div></div>`;
}

/** Formulář nastavení: fond, aktuální částka, účet a od kdy se počítá. */
function formNastaveni(ctx, v) {
  const fondy = ctx.data('investice').filter((i) => i.id && i.aktivni !== false);
  const ucty = bezneUcty(ctx);
  const n = v ? v.n : null;
  const ucetVychozi = n ? n.ucet_id : (ctx.cfg.ucet_vyplaty || (ucty[0] && ucty[0].id) || '');
  return html`<form data-akce="drobne.nastavit" autocomplete="off"><div class="form">
    <div class="field"><label for="drF">Fond</label><select id="drF" name="investice_id">
      ${fondy.map((i) => html`<option value="${i.id}" ${n && n.investice_id === i.id ? 'selected' : ''}>${i.nazev}</option>`)}
      <option value="" ${n ? '' : 'selected'}>+ nový fond…</option></select></div>
    ${n ? '' : html`<div class="field"><label for="drN">Název nového fondu</label><input id="drN" name="nazev" value="${FOND_VYCHOZI}"></div>
    <div class="field"><label for="drH">Aktuální částka ve fondu</label><input id="drH" name="hodnota" inputmode="decimal" placeholder="např. 1 250" required></div>`}
    <div class="field"><label for="drU">Platby z účtu</label><select id="drU" name="ucet_id">${ucty.map((u) => html`<option value="${u.id}" ${u.id === ucetVychozi ? 'selected' : ''}>${u.nazev}${u.banka ? ' · ' + u.banka : ''}</option>`)}</select></div>
    <div class="field"><label for="drS">Nastřádáno teď (podle ČSOB Smart)</label><input id="drS" name="start" inputmode="decimal" value="${v ? String(v.nastradano).replace('.', ',') : ''}" placeholder="např. 185,40"></div>
  </div>
  <p class="note">Zaokrouhlovat se budou platby zapsané až po uložení – starší už jsou ve stavu ze Smartu. Každý výdaj z účtu se zaokrouhlí nahoru na celých ${KROK} Kč (kromě trvalých plateb a převodů). Rozdíl se hned odečte z účtu a střádá se. Po ${PRAH} Kč jde ${PRAH} Kč do fondu.</p>
  <div class="formbar">${n ? html`<button type="button" class="btn2" data-akce="drobne.zrusitUpravu">Zpět</button>` : html`<span></span>`}<button type="submit">${n ? 'Uložit' : 'Zapnout Drobné'}</button></div></form>`;
}

function render(ctx) {
  const v = ctx.drobne();
  if (!v || ctx.ui.drobneUprava) {
    return karta('teal', v ? 'Nastavení Drobných' : 'Fondy – ČSOB Drobné', html`${v ? '' : html`<p class="muted small">Zadej fond a kolik v něm teď máš. Od zvoleného dne se každá platba zaokrouhlí na ${KROK} Kč a drobné se střádají do ${PRAH} Kč.</p>`}${formNastaveni(ctx, v)}`);
  }
  const mesice = drobnePoMesicich(v).slice(0, 12);
  const prevody = [...v.prevody].reverse().slice(0, 12);
  const posledni = [...v.drobne].reverse().slice(0, 10);
  return html`${karta('teal', fondNazev(ctx, v), html`
    <div class="num" style="font-size:26px">${kc2(v.hodnotaFondu)}</div>
    <div class="muted small">${v.stav ? 'zadáno ' + kc2(v.stav.hodnota) + ' k ' + datum(v.stav.datum) : 'zatím nezadaná částka'}${v.prevodyPoStavu ? ' + převedeno ' + kc(v.prevodyPoStavu) : ''}</div>
    ${strada(v)}
    ${v.n.start ? html`<div class="muted small">z toho zadáno při nastavení ${kc2(v.n.start)}</div>` : ''}
    <div class="kv">
      <div><span class="muted">Odloženo od nastavení</span><span class="num">${kc2(v.odlozenoCelkem)}</span></div>
      <div><span class="muted">Převodů do fondu</span><span class="num">${v.prevody.length}× ${kc(v.n.prah)}</span></div>
      <div><span class="muted">Účet</span><span>${(ctx.data('ucty').find((u) => u.id === (v.n.ucet_id || ctx.cfg.ucet_vyplaty)) || {}).nazev || '–'}</span></div>
    </div>
    <form data-akce="drobne.hodnota" autocomplete="off"><h3>Přepsat aktuální částku</h3>
      <p class="muted small">Podle ČSOB Smart (dlaždice Investice). Od toho dne se převody přičítají k nové částce.</p>
      <div class="form"><div class="field"><label for="drA">Částka ve fondu</label><input id="drA" name="hodnota" inputmode="decimal" required></div>
      <div class="field"><label for="drD">Ke dni</label><input id="drD" name="datum" type="date" value="${ctx.dnes}" max="${ctx.dnes}"></div></div>
      <div class="formbar"><button type="button" class="btn2" data-akce="drobne.upravit">Nastavení</button><button type="submit">Uložit částku</button></div></form>`)}
  ${karta('teal', 'Převody do fondu', prevody.length ? html`<div class="mlist">${prevody.map((p) => html`<div class="mrow"><span class="d">${datumKratce(p.datum)}</span><span class="n">Do fondu</span><span class="a pos">+${kc(p.castka)}</span></div>`)}</div>`
    : html`<p class="muted small">Zatím žádný – převede se, až se nastřádá ${kc(v.n.prah)}.</p>`)}
  ${mesice.length ? karta('teal', 'Drobné po měsících', html`<div class="mlist">${mesice.map((m) => html`<div class="mrow">
    <span class="n">${mesicRok(m.mesic)} <span class="note">${plateb(m.plateb)}</span>${m.prevodu ? html` <span class="st st-ok">${m.prevodu}× do fondu</span>` : ''}</span><span class="a">${kc2(m.odlozeno)}</span></div>`)}</div>`) : ''}
  ${posledni.length ? karta('teal', 'Poslední zaokrouhlení', html`<div class="mlist">${posledni.map((d) => html`<div class="mrow"><span class="d">${datumKratce(d.datum)}</span>
    <span class="n">${d.popis} <span class="note">platba ${kc2(d.castka)}</span></span><span class="a">+${kc2(d.odlozeno)}</span></div>`)}</div>`) : ''}
  ${karta('', '', html`<div class="formbar"><span></span><button type="button" class="btn2" data-akce="drobne.vypnout">Vypnout Drobné</button></div>`)}`;
}

function karty(ctx) {
  const v = ctx.drobne();
  if (!v) return [{ id: 'drobne', nazev: 'Fondy', barva: 'teal', poradi: 39, souhrn: { hodnota: '', pod: 'Drobné nejsou nastavené' },
    html: karta('teal', 'Fondy – ČSOB Drobné', html`<p class="muted small">Zatím nenastaveno.</p><div class="hbtns"><button type="button" class="btn2" data-akce="drobne.otevrit">Nastavit</button></div>`) }];
  return [{ id: 'drobne', nazev: 'Fondy', barva: 'teal', poradi: 39,
    souhrn: { hodnota: kc(v.hodnotaFondu), pod: 'střádá se ' + kc(Math.floor(v.nastradano)) + ' / ' + kc(v.n.prah) },
    html: karta('teal', fondNazev(ctx, v), html`<div class="num" style="font-size:24px">${kc2(v.hodnotaFondu)}</div>${strada(v)}
      <div class="hbtns"><button type="button" class="btn2" data-akce="drobne.otevrit">Otevřít Fondy</button></div>`) }];
}

const cislo = (s) => { const x = Number(String(s ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(x) ? x : NaN; };
const jeDatum = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

export default {
  id: 'drobne',
  nazev: 'Fondy – ČSOB Drobné',
  popis: 'Fond s aktuální částkou; každá platba se zaokrouhlí na 20 Kč, drobné se odečtou z účtu a po 300 Kč jdou do fondu.',
  ikona: 'plany',
  tabulky: ['investice', 'investice_historie'],
  planySub: [{ id: 'fondy', nazev: 'Fondy', render }],
  karty,
  polozky: (ctx) => { const v = ctx.drobne(); if (!v) return [];
    const i = ctx.data('investice').find((x) => x.id === v.n.investice_id) || {};
    return [{ id: 'drobne-' + v.n.investice_id, banka: i.instituce || 'ČSOB', poradi: 300, nazev: fondNazev(ctx, v), hodnota: v.hodnotaFondu, hodnotaText: kc(v.hodnotaFondu),
      pod: 'střádá se ' + kc(Math.floor(v.nastradano)) + ' / ' + kc(v.n.prah),
      detail: [['Převodů do fondu', v.prevody.length + '× ' + kc(v.n.prah)], ['Odloženo celkem', kc2(v.odlozenoCelkem)], ['Zadaná částka', v.stav ? kc2(v.stav.hodnota) + ' k ' + datum(v.stav.datum) : '–']],
      tlacitka: [{ text: 'Otevřít Fondy', akce: 'drobne.otevrit', data: {} }] }]; },
  stavy: (ctx) => { const v = ctx.drobne(); if (!v) return [];
    return [{ klic: 'd_' + v.n.investice_id, skupina: 'Investice', label: fondNazev(ctx, v) + ' – částka ve fondu', hodnota: v.hodnotaFondu, k_datu: v.stav ? v.stav.datum : '',
      uloz: (h, _b, d) => [{ pridat: 'investice_historie', radek: { datum: d, investice_id: v.n.investice_id, hodnota: h } }] }]; },
  jmeni: (ctx) => { const v = ctx.drobne(); return v ? [{ nazev: fondNazev(ctx, v), pod: 'střádá se ' + kc(Math.floor(v.nastradano)) + ' / ' + kc(v.n.prah), hodnota: v.hodnotaFondu, skupina: 'Investice' }] : []; },
  akce: {
    'drobne.otevrit': (ctx) => { ctx.prejdi('plany', 'fondy'); },
    'drobne.upravit': (ctx) => { ctx.ui.drobneUprava = true; },
    'drobne.zrusitUpravu': (ctx) => { ctx.ui.drobneUprava = false; },
    'drobne.nastavit': async (ctx, el, f, app) => {
      const s = app.store;
      const od = ctx.dnes;
      const v = ctx.drobne();
      if (!f.ucet_id) throw new Error('Vyber účet, ze kterého se platí kartou.');
      const start = f.start === undefined || String(f.start).trim() === '' ? 0 : cislo(f.start);
      if (!Number.isFinite(start) || start < 0 || start >= PRAH) throw new Error('„Nastřádáno teď“ musí být číslo od 0 do ' + (PRAH - 1) + ' Kč.');
      let id = f.investice_id;
      if (!id) {
        const nazev = String(f.nazev || '').trim() || FOND_VYCHOZI;
        const h = cislo(f.hodnota);
        if (!Number.isFinite(h) || h < 0) throw new Error('Zadej aktuální částku ve fondu (číslo).');
        const i = await s.pridej('investice', { nazev, instituce: 'ČSOB', od, aktivni: true, poznamka: 'ČSOB Drobné' });
        id = i.id;
        await s.pridej('investice_historie', { datum: od, investice_id: id, hodnota: h });
      } else if (v && v.n.investice_id === id && v.prevodyPoStavu) {
        // převody do fondu spočítané před novým uložením se zapíšou do částky fondu, aby se neztratily
        await s.pridej('investice_historie', { datum: od, investice_id: id, hodnota: v.hodnotaFondu });
      }
      await s.nastavVice({ drobne: { od, ucet_id: f.ucet_id, investice_id: id, krok: KROK, prah: PRAH, start, nastaveno: casZapisu() } });
      ctx.ui.drobneUprava = false;
      ctx.zprava('Drobné jsou nastavené.');
    },
    'drobne.hodnota': async (ctx, el, f, app) => {
      const v = ctx.drobne();
      if (!v) throw new Error('Drobné nejsou nastavené.');
      const h = cislo(f.hodnota);
      if (!Number.isFinite(h) || h < 0) throw new Error('Zadej částku ve fondu (číslo).');
      const d = jeDatum(f.datum) && f.datum <= ctx.dnes ? f.datum : ctx.dnes;
      await app.store.pridej('investice_historie', { datum: d, investice_id: v.n.investice_id, hodnota: h });
      ctx.zprava('Částka ve fondu uložena.');
    },
    'drobne.vypnout': async (ctx, el, f, app) => {
      if (!ctx.potvrd('Vypnout Drobné? Platby se přestanou zaokrouhlovat a odečítat. Fond a zadané částky v tabulce zůstanou.')) return false;
      await app.store.nastavVice({ drobne: '' });
      ctx.zprava('Drobné vypnuty.');
    }
  }
};
