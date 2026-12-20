/* Modul Účty: běžné a spořicí účty, historie zůstatků. */
import { html, karta, radek, trida } from '../html.js';
import { kc, sk, pct, datum, datumKratce, cislo, prectiMinimum, TYPY_UCTU } from '../texty.js';
import { beznyMinimum, TYP_ZDROJ_KOTVY } from '../vypocty/zustatky.js';
import { tokUctu } from '../vypocty/ucty.js';

/** Je účet běžný účet výplaty, u kterého jde nastavit, kolik na něm vždy nechat? (jen se spořicím účtem) */
const jeBeznyVyplaty = (ctx, id) => !!ctx.cfg.ucet_vyplaty && id === ctx.cfg.ucet_vyplaty && !!ctx.cfg.ucet_sporici && ctx.cfg.ucet_sporici !== id;

/** Formulář „Kolik nechat na účtu“ přímo v detailu běžného účtu. */
function minimumForm(ctx, u) {
  return html`<form class="minform" data-akce="ucty.minimumUlozit" autocomplete="off">
    <div class="field"><label for="uMin">Na tomto účtu vždy nechat (Kč)</label><input id="uMin" name="bezny_minimum" inputmode="decimal" value="${cislo(ctx.cfg.bezny_minimum)}" placeholder="0">
      <span class="note">Výdaj se odečte jen nad tuto částku, zbytek se vezme ze spořicího účtu. Prázdné nebo 0 = až do nuly.</span></div>
    <div class="formbar"><button type="button" class="btn2" data-akce="ucty.minimum" data-id="${u.id}">Zrušit</button><button type="submit">Uložit</button></div>
  </form>`;
}

/** Zadané stavy účtů (bez starých řádků „pohyb“), nejnovější nahoře. kotva = stav, od kterého se zůstatek účtu teď počítá. */
export function zadaneStavy(stavy, ucty, dnes, ucetId) {
  const jmena = new Map((ucty || []).filter((u) => u.id).map((u) => [u.id, u.banka + ' – ' + u.nazev]));
  const rad = (stavy || []).map((s, i) => ({ s, i })).filter(({ s }) => s.ucet_id && jmena.has(s.ucet_id) && s.datum && s.zustatek !== '' && s.zustatek !== null && s.zustatek !== undefined
    && TYP_ZDROJ_KOTVY(s) && (!ucetId || s.ucet_id === ucetId));
  const kotvy = new Map();
  for (const r of rad) { if (r.s.datum > dnes) continue; const k = kotvy.get(r.s.ucet_id); if (!k || r.s.datum > k.s.datum || (r.s.datum === k.s.datum && r.i > k.i)) kotvy.set(r.s.ucet_id, r); }
  return rad.sort((a, b) => b.s.datum.localeCompare(a.s.datum) || b.i - a.i)
    .map((r) => ({ ...r.s, ucet: jmena.get(r.s.ucet_id), kotva: kotvy.get(r.s.ucet_id) === r }));
}

/** „zapsáno 20. 12. 14:05“ ze sloupce zapsano (YYYY-MM-DD HH:MM:SS). */
function kdyZapsano(z) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(z || ''));
  return m ? 'zapsáno ' + Number(m[3]) + '. ' + Number(m[2]) + '. ' + m[1] + ' ' + m[4] + ':' + m[5] : '';
}

/** Seznam zadaných stavů s křížkem pro smazání (Zápis → Stavy, nebo jen jeden účet v detailu). */
export function seznamStavu(ctx, ucetId) {
  const r = zadaneStavy(ctx.data('stavy'), ctx.data('ucty'), ctx.dnes, ucetId);
  if (!r.length) return html`<p class="muted small">Zatím žádný zadaný stav.</p>`;
  const max = ucetId ? 15 : 40;
  return html`<div class="mlist">${r.slice(0, max).map((s) => html`<div class="mrow"><span class="d">${s.datum.slice(0, 4) === String(ctx.dnes).slice(0, 4) ? datumKratce(s.datum) : datum(s.datum)}</span>
    <span class="n">${ucetId ? 'Zadaný stav' : s.ucet}${s.kotva ? html` <span class="st st-src">počítá se od něj</span>` : ''}
      <span class="note">${[s.zdroj || 'ručně', kdyZapsano(s.zapsano)].filter(Boolean).join(' · ')}</span></span>
    <span class="a">${kc(s.zustatek)}</span>
    ${s.id ? html`<button type="button" class="btnx" data-akce="ucty.smazatStav" data-id="${s.id}" title="Smazat stav" aria-label="Smazat stav ${s.ucet} ${datum(s.datum)}">×</button>` : ''}</div>`)}</div>
    ${r.length > max ? html`<div class="note">Ukazuje se ${max} nejnovějších z ${r.length}.</div>` : ''}`;
}

const typNazev = (t) => (TYPY_UCTU.find((x) => x.id === t) || { nazev: t || 'Účet' }).nazev;

const editorUctu = {
  nadpisNovy: 'Nový účet', nadpis: 'Upravit účet', barva: 'blue', mazani: 'skryt',
  pole: [
    { n: 'banka', l: 'Banka', typ: 'text', povinne: true, placeholder: 'např. Moje banka' },
    { n: 'nazev', l: 'Název účtu', typ: 'text', povinne: true, placeholder: 'např. Běžný účet' },
    { n: 'typ', l: 'Typ', typ: 'select', moznosti: () => TYPY_UCTU.map((t) => [t.id, t.nazev]), vychozi: () => 'bezny' },
    { n: 'urok_pa', l: 'Úrok ročně', typ: 'procenta', placeholder: 'jen u spořicích' },
    { n: 'zustatek', l: 'Zůstatek dnes', typ: 'castka', docasne: true, placeholder: '0' },
    { n: 'poznamka', l: 'Poznámka', typ: 'text' }
  ],
  poUlozeni: async (ctx, u, stary, docasne) => {
    if (!stary) {
      if (!u.poradi) await ctx.store.uprav('ucty', u.id, { poradi: ctx.data('ucty').length, napojeni: 'rucne' });
      if (docasne.zustatek !== null && docasne.zustatek !== undefined) await ctx.store.pridej('stavy', { datum: ctx.dnes, ucet_id: u.id, zustatek: docasne.zustatek, zdroj: 'ručně' });
      ctx.ui.banka = u.banka;
    }
  }
};

/** Řádky detailu: co se od zadaného stavu přičetlo / odečetlo (posledních 8) a dorovnání ze spořicího. */
function dopocitano(u) {
  const z = u.zmenyOdStavu || [];
  if (!z.length) return [['Od té doby', 'beze změn']];
  const out = z.slice(-8).map((x) => [datumKratce(x.datum) + ' ' + x.popis, sk(x.castka), x.castka > 0 ? 'pos' : '']);
  if (z.length > 8) out.unshift(['… a dalších ' + (z.length - 8) + ' změn', '']);
  if (u.dorovnano) out.push(['Dorovnáno ze spořicího celkem', '+' + kc(u.dorovnano), 'pos']);
  out.push(['Zůstatek dnes (dopočítaný)', kc(u.zustatek)]);
  return out;
}

function polozky(ctx) {
  const trvale = ctx.zapnuto('trvale') ? ctx.data('trvale_platby') : [];
  return ctx.uctyPrehled().map((u) => {
    const detail = u.kotva
      ? [['Zadaný stav ' + datum(u.kotva.datum), kc(u.kotva.zustatek)], ...dopocitano(u)]
      : [['Stav k', u.k_datu ? datum(u.k_datu) : 'zatím nezadán']];
    if (u.minule !== null) detail.push(['Na konci minulého měsíce', kc(u.minule)]);
    if (u.zmena !== null) detail.push(['Změna tento měsíc', sk(u.zmena), trida(u.zmena)]);
    if (u.typ === 'sporici') {
      detail.push(['Úrok za měsíc po dani (odhad)', '+' + kc(u.vynosMesicne), 'pos']);
      detail.push(['Odhad ke konci měsíce', kc(u.odhadKonecMesice)]);
    }
    const tok = trvale.length ? tokUctu(u.id, trvale) : null;
    // tok z trvalých plateb má smysl u účtů, kam něco pravidelně přichází (u účtu výplaty je přehled v Útratách)
    if (tok && tok.prichazi.length && u.id !== ctx.cfg.ucet_vyplaty) {
      tok.prichazi.forEach((x) => detail.push([x.nazev, '+' + kc(x.castka), 'pos']));
      tok.odchazi.forEach((x) => detail.push([x.nazev, '−' + kc(x.castka)]));
      detail.push(['Měsíčně zůstává', sk(tok.zustava), trida(tok.zustava)]);
    }
    const bezny = jeBeznyVyplaty(ctx, u.id);
    if (bezny) detail.push(['Na účtu vždy nechat', beznyMinimum(ctx.cfg) ? kc(beznyMinimum(ctx.cfg)) : 'nenastaveno']);
    const pod = (typNazev(u.typ) === u.nazev ? (u.typ === 'sporici' ? '' : 'běžný účet') : typNazev(u.typ)) +
      (u.typ === 'sporici' && u.urok_pa ? ' · úrok ' + pct(u.urok_pa / 100, 1) + ' · ke konci měsíce ' + kc(u.odhadKonecMesice) + ' (+' + kc(u.vynosMesicne) + ' úrok)' : '');
    return { id: u.id, banka: u.banka, poradi: 100 + (Number(u.poradi) || 0), nazev: u.nazev, hodnota: u.zustatek || 0, hodnotaText: kc(u.zustatek), pod, detail,
      formular: bezny && ctx.ui.minimum === u.id || ctx.ui.stavy === u.id
        ? html`${bezny && ctx.ui.minimum === u.id ? minimumForm(ctx, u) : ''}${ctx.ui.stavy === u.id ? html`<div class="stavy-ucet"><h3>Zadané stavy</h3>${seznamStavu(ctx, u.id)}</div>` : ''}` : '',
      tlacitka: [...(bezny && ctx.ui.minimum !== u.id ? [{ text: 'Kolik nechat na účtu', akce: 'ucty.minimum', data: { id: u.id } }] : []),
        { text: 'Upravit účet', akce: 'editor.otevrit', data: { tab: 'ucty', id: u.id } }, { text: 'Zapsat zůstatek', akce: 'prejdi', data: { tab: 'zapis', sub: 'stavy' } },
        { text: ctx.ui.stavy === u.id ? 'Skrýt zadané stavy' : 'Zadané stavy', akce: 'ucty.stavy', data: { id: u.id } },
        { text: 'Smazat i s daty', akce: 'ucty.smazatVse', data: { id: u.id } }] };
  });
}

function stavy(ctx) {
  return ctx.uctyPrehled().map((u) => ({
    klic: 'u_' + u.id, skupina: 'Účty', label: u.banka + ' – ' + u.nazev, hodnota: u.zustatek, k_datu: u.k_datu,
    napoveda: u.kotva ? 'dopočítáno od stavu ' + datumKratce(u.kotva.datum) + ' – přepiš podle banky, když nesedí' : 'zatím nezadáno – zadej aktuální zůstatek',
    uloz: (v, _b, d) => [{ pridat: 'stavy', radek: { datum: d, ucet_id: u.id, zustatek: v, zdroj: 'ručně' } }]
  }));
}

function karty(ctx) {
  const p = ctx.uctyPrehled();
  if (!p.length) return [];
  const sporici = p.filter((u) => u.typ === 'sporici');
  const bezne = p.filter((u) => u.typ !== 'sporici');
  const out = [];
  const suma = (a) => a.reduce((s, u) => s + (u.zustatek || 0), 0);
  // jedna dlaždice pro běžné i spořicí účty (id 'sporici' kvůli uloženému rozložení dlaždic)
  const pocet = (n) => n + (n === 1 ? ' účet' : n < 5 ? ' účty' : ' účtů');
  const obe = sporici.length && bezne.length;
  const hlava = (nazev, a) => (obe ? html`<h3 class="ucetHlava"><span>${nazev}</span><span class="num">${kc(suma(a))}</span></h3>` : '');
  const radkyBezne = bezne.map((u) => {
    const r = radek(u.nazev, u.banka, kc(u.zustatek), u.zmena ? sk(u.zmena) + ' tento měsíc' : '', trida(u.zmena));
    if (!jeBeznyVyplaty(ctx, u.id)) return r;
    const m = beznyMinimum(ctx.cfg);
    // běžný účet výplaty: klepnutím rovnou k nastavení, kolik na něm nechávat
    return html`<button type="button" class="lrow-btn" data-akce="ucty.otevritMinimum" data-id="${u.id}" title="Kolik nechat na účtu">${r}
      <span class="lrow-pozn">${m ? 'vždy nechat ' + kc(m) + ' ›' : 'nastavit, kolik na účtu nechat ›'}</span></button>`;
  });
  const radkySporici = sporici.map((u) =>
    radek(u.nazev, u.banka + (u.urok_pa ? ' · úrok ' + pct(u.urok_pa / 100, 1) : '') + (u.urok_pa && u.zustatek ? ' · ke konci měsíce ' + kc(u.odhadKonecMesice) : ''), kc(u.zustatek),
      u.urok_pa && u.zustatek ? '+' + kc(u.vynosMesicne) + ' úrok' : '', 'pos'));
  const nazev = obe ? 'Účty' : sporici.length ? 'Spořicí účty' : 'Běžné účty';
  out.push({ id: 'sporici', nazev, barva: 'blue', poradi: 30,
    souhrn: { hodnota: kc(suma(p)), pod: obe ? 'běžné ' + kc(suma(bezne)) + ' · spořicí ' + kc(suma(sporici)) : pocet(p.length) },
    html: karta('blue', nazev, html`${bezne.length ? html`${hlava('Běžné', bezne)}${radkyBezne}` : ''}${sporici.length ? html`${hlava('Spořicí', sporici)}${radkySporici}` : ''}`,
      html`<span class="num">${kc(suma(p))}</span>`) });
  return out;
}

export default {
  id: 'ucty',
  nazev: 'Účty',
  popis: 'Běžné a spořicí účty, zůstatky a úrok. Seskupené podle banky.',
  ikona: 'ucty',
  vychozi: true,
  tabulky: ['ucty', 'stavy'],
  polozky, stavy, karty,
  /** Pod formulářem Zápis → Stavy: seznam zadaných stavů účtů se smazáním. */
  stavyPod: (ctx) => (ctx.data('ucty').some((u) => u.id) ? [karta('blue', 'Zadané stavy účtů', html`<p class="muted small">Zůstatek každého účtu se počítá od posledního stavu (označený „počítá se od něj“). Když stav nesedí, smaž ho křížkem – počítat se bude od předchozího.</p>${seznamStavu(ctx)}`)] : []),
  pridat: () => [{ text: 'Účet', akce: 'editor.otevrit', data: { tab: 'ucty' } }],
  editory: { ucty: editorUctu },
  jmeni: (ctx) => ctx.uctyPrehled().map((u) => ({ nazev: u.banka + ' – ' + u.nazev, hodnota: u.zustatek || 0, skupina: u.typ === 'sporici' ? 'Spořicí účty' : 'Běžné účty' })),
  akce: {
    'ucty.stavy': (ctx, el) => { ctx.ui.stavy = ctx.ui.stavy === el.dataset.id ? '' : el.dataset.id; },
    /** Smaže jeden zadaný stav účtu (po potvrzení); zůstatek se pak počítá od předchozího stavu. */
    'ucty.smazatStav': async (ctx, el) => {
      const s = ctx.data('stavy').find((x) => x.id === el.dataset.id);
      if (!s) return;
      const u = ctx.data('ucty').find((x) => x.id === s.ucet_id);
      if (!ctx.potvrd('Smazat stav ' + (u ? u.banka + ' – ' + u.nazev : 'účtu') + ' k ' + datum(s.datum) + ' (' + kc(s.zustatek) + ')?\n\nŘádek se z tabulky odstraní a zůstatek se bude počítat od předchozího stavu.')) return false;
      await ctx.store.smaz('stavy', s.id);
      ctx.zprava('Stav smazán. Zůstatky se přepočítaly.');
    },
    'ucty.minimum': (ctx, el) => { ctx.ui.minimum = ctx.ui.minimum === el.dataset.id ? '' : el.dataset.id; },
    /** Z Přehledu: Účty → běžný účet rozbalený s formulářem „Kolik nechat na účtu“. */
    'ucty.otevritMinimum': (ctx, el) => {
      const u = ctx.data('ucty').find((x) => x.id === el.dataset.id);
      if (!u) return;
      ctx.prejdi('ucty');
      ctx.ui.ucet = u.id; ctx.ui.banka = u.banka; ctx.ui.minimum = u.id;
    },
    'ucty.minimumUlozit': async (ctx, el, f) => {
      const m = prectiMinimum(f.bezny_minimum);
      await ctx.store.nastavVice({ bezny_minimum: m });
      ctx.ui.minimum = '';
      ctx.zprava(m ? 'Na běžném účtu se teď vždy nechá ' + kc(m) + ', zbytek výdajů jde ze spořicího.' : 'Výdaje jdou z běžného účtu až do nuly.');
    },
    /** Smaže účet natrvalo i s jeho platbami, stavy a trvalými platbami. Předtím záloha tabulky a dvojí dotaz. */
    'ucty.smazatVse': async (ctx, el) => {
      const u = ctx.data('ucty').find((x) => x.id === el.dataset.id);
      if (!u) return;
      const D = dataUctu({ pohyby: ctx.data('pohyby'), stavy: ctx.data('stavy'), trvale: ctx.data('trvale_platby'), dluhopisy: ctx.data('dluhopisy') }, u.id, ctx.cfg);
      const n = (k, a, b, c) => k + ' ' + (k === 1 ? a : k > 1 && k < 5 ? b : c);
      if (!ctx.potvrd('Smazat účet „' + u.banka + ' – ' + u.nazev + '“ natrvalo?\n\nSmaže se z tabulky:\n· ' + n(D.pohyby.length, 'platba', 'platby', 'plateb') +
        '\n· ' + n(D.stavy.length, 'zadaný stav', 'zadané stavy', 'zadaných stavů') + '\n· ' + n(D.trvale.length, 'trvalá platba', 'trvalé platby', 'trvalých plateb') +
        (D.dluhopisy ? '\n\n' + n(D.dluhopisy, 'dluhopis má', 'dluhopisy mají', 'dluhopisů má') + ' tento účet pro výnosy – zůstanou, jen bez účtu.' : '') +
        '\n\nPředtím se uloží záloha tabulky na Disk.')) return false;
      let bezUctu = [];
      if (D.bezUctu.length && ctx.potvrd('U účtu výplaty je ještě ' + n(D.bezUctu.length, 'platba zapsaná', 'platby zapsané', 'plateb zapsaných') +
        ' bez vybraného účtu (počítají se k tomuto účtu). Smazat je taky?\n\nOK = smazat i je, Zrušit = nechat je.')) bezUctu = D.bezUctu;
      if (ctx.store.zalohuj && ctx.store.druh === 'sheets') {
        try { await ctx.store.zalohuj('před smazáním účtu', ctx.store.verzeAplikace); } catch (e) { throw new Error('Nepodařilo se udělat zálohu tabulky, proto se nic nesmazalo. ' + e.message); }
      }
      if (D.pohyby.length || bezUctu.length) await ctx.store.smazVice('pohyby', [...D.pohyby, ...bezUctu]);
      if (D.stavy.length) await ctx.store.smazVice('stavy', D.stavy);
      if (D.trvale.length && ctx.store.maTabulku('trvale_platby')) await ctx.store.smazVice('trvale_platby', D.trvale);
      await ctx.store.smazVice('ucty', [u.id]);
      if (Object.keys(D.config).length) await ctx.store.nastavVice(D.config);
      ctx.ui.ucet = '';
      ctx.zprava('Účet „' + u.nazev + '“ i s daty je smazaný. Záloha tabulky je na Disku.');
    }
  }
};

/** Co všechno patří k účtu: id plateb, stavů, trvalých plateb; platby bez účtu (jen u účtu výplaty); nastavení k vynulování. */
export function dataUctu({ pohyby = [], stavy = [], trvale = [], dluhopisy = [] }, id, cfg = {}) {
  const config = {};
  if (cfg.ucet_vyplaty === id) config.ucet_vyplaty = '';
  if (cfg.ucet_sporici === id) config.ucet_sporici = '';
  return {
    pohyby: pohyby.filter((p) => p.id && p.ucet_id === id).map((p) => p.id),
    bezUctu: cfg.ucet_vyplaty === id ? pohyby.filter((p) => p.id && !p.ucet_id).map((p) => p.id) : [],
    stavy: stavy.filter((s) => s.id && s.ucet_id === id).map((s) => s.id),
    trvale: trvale.filter((t) => t.id && (t.ucet_id === id || t.na_ucet_id === id)).map((t) => t.id),
    dluhopisy: dluhopisy.filter((d) => d.ucet_id === id).length,
    config
  };
}
