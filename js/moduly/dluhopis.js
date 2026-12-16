/* Modul Pevný výnos / dluhopis: vklad, měsíční výnos, splatnost, kolik už přišlo. */
import { html, trida } from '../html.js';
import { kc, sk, pct, datum } from '../texty.js';
import { souhrnDluhopisu, denVynosu, vynosPrisel } from '../vypocty/produkty.js';

export const souhrny = (ctx) => ctx.pamet.dl || (ctx.pamet.dl = ctx.data('dluhopisy').filter((d) => d.aktivni !== false && d.id)
  .map((d) => souhrnDluhopisu(d, ctx.data('dluhopis_vynosy'), ctx.dnes)));

const editor = {
  nadpisNovy: 'Nový dluhopis / pevný výnos', nadpis: 'Upravit dluhopis', barva: 'purple', mazani: 'skryt',
  pole: [
    { n: 'nazev', l: 'Název', typ: 'text', povinne: true },
    { n: 'emitent', l: 'Emitent / kde', typ: 'text' },
    { n: 'vklad', l: 'Vklad', typ: 'castka', povinne: true },
    { n: 'datum_vkladu', l: 'Datum vkladu', typ: 'datum' },
    { n: 'vynos_mesicne', l: 'Výnos měsíčně (čistý)', typ: 'castka', povinne: true },
    { n: 'prvni_vynos', l: 'První výnos', typ: 'datum', povinne: true, napoveda: 'podle dne se počítají další výplaty' },
    { n: 'vynos_den', l: 'Výnos chodí nejpozději (den v měsíci)', typ: 'cislo', min: 1, max: 31, cele: true, placeholder: 'např. 20',
      napoveda: 'do toho dne se výnos podle plánu nepřipíše; když přijde dřív, zapiš ho. Prázdné = den prvního výnosu' },
    { n: 'splatnost', l: 'Splatnost', typ: 'datum', povinne: true },
    { n: 'poznamka', l: 'Poznámka', typ: 'text' }
  ]
};
const editorVynosu = {
  nadpisNovy: 'Připsaný výnos', nadpis: 'Upravit výnos', barva: 'purple', mazani: 'smazat',
  pole: [
    { n: 'dluhopis_id', l: 'Dluhopis', typ: 'select', moznosti: (ctx) => ctx.data('dluhopisy').map((d) => [d.id, d.nazev]) },
    { n: 'datum', l: 'Datum', typ: 'datum', povinne: true },
    { n: 'castka', l: 'Částka', typ: 'castka', povinne: true },
    { n: 'poznamka', l: 'Poznámka', typ: 'text' }
  ],
  poznamkaFormulare: 'Za měsíc, ve kterém výnos nezapíšeš, aplikace počítá s výnosem podle plánu (v nejzazší den výnosu). Zapsaný výnos plán za svůj měsíc nahradí; výnos 0 Kč znamená, že nepřišel.'
};

/** Výnos za tento měsíc: zapsaný / nepřišel / čeká se (do kdy). */
function tentoMesic(ctx, s) {
  const mes = ctx.dnes.slice(0, 7);
  const z = ctx.data('dluhopis_vynosy').filter((v) => v.dluhopis_id === s.id && String(v.datum || '').slice(0, 7) === mes);
  if (z.some(vynosPrisel)) return { stav: 'prisel', text: 'připsán ' + kc(z.filter(vynosPrisel).reduce((t, v) => t + (Number(v.castka) || 0), 0)) };
  if (z.length) return { stav: 'neprisel', text: 'nepřišel', radky: z };
  if (!s.prvni_vynos || mes < s.prvni_vynos.slice(0, 7) || (s.splatnost && mes > s.splatnost.slice(0, 7))) return { stav: 'zadny', text: '' };
  const den = denVynosu(s), kdy = den + '. ' + Number(mes.slice(5, 7)) + '.';
  return { stav: 'ceka', text: Number(ctx.dnes.slice(8, 10)) >= den ? 'podle plánu ' + kdy : 'čeká se (plán ' + kdy + ')' };
}
const tlacitkaMesice = (t, s) => (t.stav === 'ceka' ? [{ text: 'Tento měsíc nepřišel', akce: 'dluhopis.neprislo', data: { id: s.id } }]
  : t.stav === 'neprisel' ? [{ text: 'Zrušit „nepřišel“', akce: 'dluhopis.neprisloZrusit', data: { id: s.id } }] : []);

function detail(s) {
  return [['Výnos ročně', pct(s.pa, 2)], ['Vyděláno' + (s.odhad ? ' (podle plánu)' : ''), sk(s.vydelano), 'pos'], ['Letos', kc(s.letos)], ['Ještě přijde', kc(s.zbyva)],
    ['Připsáno výnosů', s.pripsano + ' z ' + s.pocet], ['Splatnost', datum(s.splatnost)],
    ...(Number(s.vynos_den) ? [['Výnos chodí nejpozději', s.vynos_den + '. v měsíci']] : [])];
}

function vyhled(ctx) {
  return souhrny(ctx).map((s) => { const t = tentoMesic(ctx, s); return { poradi: 25, html: html`<section class="card c-purple"><h2>${s.nazev} – pevný výnos</h2>
    <div class="num" style="font-size:24px"><span class="pos">${kc(s.vydelano)}</span> <span class="muted" style="font-size:15px">vyděláno z ${kc(s.celkem)}</span></div>
    <div class="bar"><div style="width:${((s.prubeh || 0) * 100).toFixed(1)}%"></div></div>
    <div class="kv">${[['Vloženo', kc(s.vklad)], ['Splatnost', datum(s.splatnost)], ['Připsáno výnosů', s.pripsano + ' z ' + s.pocet], ['Zbývá do splatnosti', (s.zbyvaMes ?? '–') + ' měsíců'],
      ['Vyděláno letos', kc(s.letos)], ['Ještě přijde', kc(s.zbyva)]].map(([l, v]) => html`<div><span class="muted">${l}</span><span class="num">${v}</span></div>`)}</div>
    ${t.text ? html`<div class="small">Výnos tento měsíc: <b>${t.text}</b></div>` : ''}
    ${s.odhad ? html`<div class="note">Měsíce bez zapsaného výnosu se počítají podle plánu (${kc(s.vynos_mesicne)} měsíčně). Skutečné výnosy můžeš zapsat tlačítkem níže.</div>` : ''}
    <div class="hbtns"><button type="button" class="btn2 slim" data-akce="editor.otevrit" data-tab="dluhopis_vynosy" data-predvyplnit="${JSON.stringify({ dluhopis_id: s.id, datum: ctx.dnes, castka: s.vynos_mesicne })}">Zapsat výnos</button>
      ${tlacitkaMesice(t, s).map((b) => html`<button type="button" class="btn2 slim" data-akce="${b.akce}" data-id="${b.data.id}">${b.text}</button>`)}</div></section>` }; });
}

export default {
  id: 'dluhopis',
  nazev: 'Pevný výnos / dluhopis',
  popis: 'Vklad, měsíční výnos, splatnost a kolik už přišlo.',
  ikona: 'plany',
  tabulky: ['dluhopisy', 'dluhopis_vynosy'],
  editory: { dluhopisy: editor, dluhopis_vynosy: editorVynosu },
  polozky: (ctx) => souhrny(ctx).map((s) => { const t = tentoMesic(ctx, s); return { id: s.id, banka: s.emitent || s.nazev, poradi: 400, nazev: s.nazev, hodnota: s.vklad || 0,
    pod: 'pevný výnos ' + pct(s.pa, 2) + ' · splatnost ' + datum(s.splatnost), detail: [...(t.text ? [['Výnos tento měsíc', t.text]] : []), ...detail(s)],
    tlacitka: [{ text: 'Zapsat výnos', akce: 'editor.otevrit', data: { tab: 'dluhopis_vynosy', predvyplnit: JSON.stringify({ dluhopis_id: s.id, datum: ctx.dnes, castka: s.vynos_mesicne }) } },
      ...tlacitkaMesice(t, s), { text: 'Upravit', akce: 'editor.otevrit', data: { tab: 'dluhopisy', id: s.id } }] }; }),
  pridat: () => [{ text: 'Dluhopis', akce: 'editor.otevrit', data: { tab: 'dluhopisy' } }],
  vyhled,
  jmeni: (ctx) => souhrny(ctx).filter((s) => !s.splaceno).map((s) => ({ nazev: s.nazev, pod: 'pevný výnos · splatnost ' + datum(s.splatnost), hodnota: Number(s.vklad) || 0,
    hodnota2: sk(s.vydelano) + (s.vydelanoPct !== null ? ' · ' + pct(s.vydelanoPct, 1, true) : ''), trida2: trida(s.vydelano), skupina: 'Investice' })),
  akce: {
    /** Výnos za tento měsíc nepřišel: zapíše výnos 0 Kč (plán za měsíc se tím nepřipíše na účet). */
    'dluhopis.neprislo': async (ctx, el) => {
      const s = ctx.data('dluhopisy').find((x) => x.id === el.dataset.id);
      if (!s) return;
      const mes = ctx.dnes.slice(0, 7);
      if (ctx.data('dluhopis_vynosy').some((v) => v.dluhopis_id === s.id && String(v.datum || '').slice(0, 7) === mes)) throw new Error('Za tento měsíc už je výnos zapsaný.');
      await ctx.store.pridej('dluhopis_vynosy', { dluhopis_id: s.id, datum: ctx.dnes, castka: 0, poznamka: 'nepřišlo' });
      ctx.zprava('Zapsáno: výnos ' + s.nazev + ' tento měsíc nepřišel. Až přijde, zapiš ho tlačítkem Zapsat výnos.');
    },
    /** Zruší „nepřišel“ za tento měsíc – výnos se zase počítá podle plánu. */
    'dluhopis.neprisloZrusit': async (ctx, el) => {
      const mes = ctx.dnes.slice(0, 7);
      const z = ctx.data('dluhopis_vynosy').filter((v) => v.dluhopis_id === el.dataset.id && String(v.datum || '').slice(0, 7) === mes && !vynosPrisel(v));
      for (const v of z) await ctx.store.smaz('dluhopis_vynosy', v.id);
      ctx.zprava('Výnos se tento měsíc zase počítá podle plánu.');
    }
  }
};
