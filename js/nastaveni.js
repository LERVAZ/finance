/* Nastavení: moduly, výplata, účty pro výplatu / spořicí, kategorie, vzhled, zámek, data, odhlášení. */
import { html, karta, ikona, raw } from './html.js';
import { nactiNavod } from './napoveda.js';
import { cislo, kc, precti, pridejKategorii } from './texty.js';
import { MODULY, tabulkyProModuly } from './moduly/registr.js';
import { renderKontroly } from './kontrola.js';
import { doplnky } from './doplnky.js';
import * as auth from './auth.js';
import { VERZE, DATUM_VERZE } from './verze.js';
import { datum } from './texty.js';

/** Další výplaty (druhá práce): název, nejzazší den, obvyklá částka. Uloží se tlačítkem Uložit spolu s hlavní výplatou. */
function dalsiVyplatyForm(ctx) {
  const ulozene = Array.isArray(ctx.cfg.dalsi_vyplaty) ? ctx.cfg.dalsi_vyplaty : [];
  const info = new Map(ctx.dalsiVyplaty().map((d) => [d.id, d]));
  const radky = [...ulozene, ...(ctx.ui.dvNova ? [{ id: '', nazev: '', den: '', castka: '' }] : [])];
  return html`<h3>Další výplaty (druhá práce)</h3>
    ${radky.length ? '' : html`<p class="muted small">Máš víc prací? Přidej další výplatu. Období od výplaty do výplaty se dál řídí jen hlavní výplatou.</p>`}
    ${radky.map((d, i) => { const x = info.get(d.id); return html`<div class="form dv-radek">
      <input type="hidden" name="dv_id_${i}" value="${d.id || ''}">
      <div class="field"><label for="dvN${i}">Název (např. zaměstnavatel)</label><input id="dvN${i}" name="dv_nazev_${i}" maxlength="30" value="${d.nazev || ''}" placeholder="např. Brigáda"></div>
      <div class="field"><label for="dvD${i}">Nejzazší den</label><input id="dvD${i}" name="dv_den_${i}" inputmode="numeric" value="${d.den || ''}"></div>
      <div class="field"><label for="dvC${i}">Obvyklá částka</label><input id="dvC${i}" name="dv_castka_${i}" inputmode="decimal" value="${d.castka ? cislo(d.castka) : ''}">
        ${x && x.posledni ? html`<span class="note">Teď se počítá podle poslední: <b>${kc(x.posledni.castka)}</b> (${datum(x.posledni.datum)})</span>` : ''}</div>
      <div class="field dv-akce"><button type="button" class="btn2 slim" data-akce="nastaveni.dvOdebrat" data-hodnota="${i}">Odebrat</button></div>
    </div>`; })}
    <input type="hidden" name="dv_pocet" value="${radky.length}">
    ${ctx.ui.dvNova ? '' : html`<div class="hbtns"><button type="button" class="btn2 slim" data-akce="nastaveni.dvPridat">+ Další výplata</button></div>`}
    ${radky.length ? html`<p class="note">U zapsaného příjmu z druhé práce vyber kategorii „Výplata – název“. Dokud žádný zapsaný není, počítá se s obvyklou částkou.</p>` : ''}`;
}

/** Další výplaty z formuláře Nastavení (ověřené). */
function dalsiVyplatyZFormulare(f) {
  const n = Number(f.dv_pocet) || 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    const nazev = String(f['dv_nazev_' + i] || '').trim().replace(/\s+/g, ' ');
    const denT = String(f['dv_den_' + i] || '').trim();
    const castka = precti(f['dv_castka_' + i]);
    if (!nazev) { if (!f['dv_id_' + i] && !denT && castka === null) continue; throw new Error('Napiš název další výplaty (třeba zaměstnavatele).'); }
    const den = denT === '' ? null : Number(denT);
    if (den !== null && !(den >= 1 && den <= 31 && Number.isInteger(den))) throw new Error('Den výplaty „' + nazev + '“ musí být číslo 1–31.');
    if (castka !== null && isNaN(castka)) throw new Error('Částka výplaty „' + nazev + '“ musí být číslo.');
    if (out.some((x) => x.nazev.toLocaleLowerCase('cs') === nazev.toLocaleLowerCase('cs'))) throw new Error('Výplata „' + nazev + '“ je tam dvakrát.');
    out.push({ id: f['dv_id_' + i] || 'dv' + Date.now().toString(36) + i, nazev, den, castka: castka === null ? null : Math.abs(castka) });
  }
  return out;
}

export function renderNastaveni(ctx, app) {
  if (ctx.ui.kontrola) return renderKontroly(app.store, 'nastaveni');
  if (ctx.ui.napoveda) return html`<div class="hbtns"><button type="button" class="btn2 slim" data-akce="nastaveni.napovedaZpet">← Zpět do nastavení</button></div>
    <article class="card navod">${raw(ctx.ui.napoveda)}</article>
    <div class="hbtns"><button type="button" class="btn2 slim" data-akce="nastaveni.napovedaZpet">← Zpět do nastavení</button></div>`;
  if (ctx.ui.import && doplnky.import) return doplnky.import.renderImport(app, 'nastaveni', ctx);
  const c = ctx.cfg;
  const pv = ctx.posledniVyplata();
  const zapnute = ctx.moduly.map((m) => m.id);
  const ucty = ctx.zapnuto('ucty') ? ctx.data('ucty').filter((u) => u.aktivni !== false) : [];
  const volby = (vyb, filtr) => [html`<option value="">—</option>`, ...ucty.filter(filtr).map((u) => html`<option value="${u.id}" ${u.id === vyb ? 'selected' : ''}>${u.banka} – ${u.nazev}</option>`)];
  const demo = app.store.druh === 'pamet';
  return html`
  ${!demo ? html`<div class="ucet-lista"><span class="small">Přihlášen: <b>${auth.email() || 'Google účet'}</b></span><button type="button" class="btn2 slim" data-akce="app.odhlasit">Odhlásit</button></div>` : ''}
  ${demo ? html`<div class="alert"><b>Ukázkový režim.</b> Data jsou smyšlená a nic se neukládá. <button type="button" class="btn2 slim" data-akce="app.konecUkazky">Ukončit ukázku</button></div>` : ''}
  <form class="card" data-akce="nastaveni.moduly">
    <h2>Moduly</h2>
    <p class="muted small">Vypnutý modul zmizí z aplikace. Jeho list v tabulce i data zůstanou – po zapnutí se vrátí.</p>
    <div class="tiles">${MODULY.map((m) => html`<label class="tile"><input type="checkbox" name="m_${m.id}" ${zapnute.includes(m.id) ? 'checked' : ''}>
      <span class="tile-ikona">${ikona(m.ikona)}</span><span><b>${m.nazev}</b><span class="s">${m.popis}</span></span></label>`)}</div>
    <div class="formbar"><span></span><button type="submit">Uložit moduly</button></div>
  </form>
  ${ctx.zapnuto('utraty') || ucty.length ? html`<form class="card" data-akce="nastaveni.zaklad" autocomplete="off">
    <h2>Výplata a účty</h2>
    <div class="form">
      ${ctx.zapnuto('utraty') ? html`<div class="field"><label for="nDen">Nejzazší den hlavní výplaty</label><input id="nDen" name="vyplata_den" inputmode="numeric" value="${c.vyplata_den || ''}" placeholder="např. 15">
        <span class="note">${Number(c.vyplata_den) ? 'Počítá se, že výplata přijde tento den. Když přijde dřív (nejvýš o 15 dní), zapiš ji – tím dnem začne nové období.'
          : pv ? 'Prázdné – počítá se podle poslední výplaty: ' + pv.den + '. (přišla ' + datum(pv.datum) + ').' : 'Zadej den, kdy výplata přijde nejpozději.'}</span></div>
      <div class="field"><label for="nVyp">Obvyklá hlavní výplata</label><input id="nVyp" name="vyplata_castka" inputmode="decimal" value="${cislo(c.vyplata_castka)}">
        ${pv ? html`<span class="note">Teď se počítá podle poslední výplaty: <b>${kc(pv.castka)}</b>. Když přijde jiná, zapiš ji – nebo opravíš tu zapsanou klepnutím na ni.</span>` : html`<span class="note">Použije se, dokud nezapíšeš první výplatu.</span>`}</div>` : ''}
      ${ucty.length ? html`<div class="field"><label for="nUV">Účet, na který chodí výplata</label><select id="nUV" name="ucet_vyplaty">${volby(c.ucet_vyplaty, (u) => u.typ !== 'sporici')}</select></div>
      <div class="field"><label for="nUS">Hlavní spořicí účet (převody „na spořicí“ a dorovnání)</label><select id="nUS" name="ucet_sporici">${volby(c.ucet_sporici, (u) => u.typ === 'sporici')}</select></div>` : ''}
    </div>
    ${ctx.zapnuto('utraty') ? dalsiVyplatyForm(ctx) : ''}
    <p class="note">Trvalé platby z účtu výplaty se v útratách odečítají od výplaty. Převod „na spořicí“ jde na hlavní spořicí účet a když by účet výplaty šel do mínusu, zbytek se vezme z něj.</p>
    <div class="formbar"><span></span><button type="submit">Uložit</button></div>
  </form>` : ''}
  ${!demo && doplnky.import ? karta('', 'Import ze staré tabulky', html`<p class="muted small">Jednorázový převod dat ze staré Google tabulky. Stará tabulka se jen čte, nic se v ní nezmění.</p>
    <div class="hbtns"><button type="button" class="btn2" data-akce="import.otevrit">Importovat ze staré tabulky</button></div>`) : ''}
  ${karta('', 'Nápověda', html`<p class="muted small">Návod krok za krokem: instalace na plochu, přihlášení, zápis plateb, zámek, časté potíže.</p>
    <div class="hbtns"><button type="button" class="btn2" data-akce="nastaveni.napoveda">Otevřít návod</button></div>`)}
  ${karta('', 'Kde máš peníze?', html`<p class="muted small">Napiš své banky a produkty, jak jim říkáš, a aplikace z nich rovnou založí účty a produkty.</p>
    <div class="hbtns"><button type="button" class="btn2" data-akce="nastaveni.kontrola">Založit z názvů bank a produktů</button></div>`)}
  <form class="card" data-akce="nastaveni.katPridat" autocomplete="off">
    <h2>Kategorie výdajů</h2>
    <p class="muted small">Kategorie, které se nabízejí při zápisu platby. Odebraná kategorie zmizí jen z nabídky – starší platby v ní zůstanou a v grafech se dál ukazují.</p>
    <div class="kat-seznam">${ctx.kategorie().map((k) => html`<span class="kat">${k}<button type="button" class="kat-x" data-akce="nastaveni.katOdebrat" data-hodnota="${k}" aria-label="Odebrat kategorii ${k}" title="Odebrat">×</button></span>`)}</div>
    <div class="form">
      <div class="field"><label for="nKat">Nová kategorie</label><input id="nKat" name="nazev" maxlength="40" placeholder="např. Auto" required></div>
      <button type="submit">+ Přidat kategorii</button>
    </div>
  </form>
  ${karta('', 'Vzhled a zabezpečení', html`<div class="hbtns">
    <button type="button" class="btn2" data-akce="app.motiv">${app.motiv() === 'dark' ? '☀ Světlý režim' : '☾ Tmavý režim'}</button>
    ${app.zamekPodporovan ? html`<button type="button" class="btn2" data-akce="app.zamek">${auth.zamekZapnuty() ? 'Vypnout zámek' : 'Zapnout zámek otiskem / PINem'}</button>` : html`<span class="muted small">Toto zařízení nepodporuje zámek otiskem ani Windows Hello.</span>`}
  </div>`)}
  ${!demo ? karta('', 'Data a účet Google', html`
    <p class="small">Tabulka: <b>${app.store.nazev || ''}</b>${app.store.odkaz() ? html` · <a href="${app.store.odkaz()}" target="_blank" rel="noopener">otevřít v Google tabulkách</a>` : ''}</p>
    <p class="muted small">Přihlášen: ${auth.email() || '–'}</p>
    <div class="hbtns"><button type="button" class="btn2" data-akce="app.odhlasit">Odhlásit</button></div>
    <p class="note">Do tabulky můžeš nahlížet i psát ručně. Nepřejmenovávej listy a první řádek (hlavičku). Nové sloupce na konci listu aplikace nechá být.</p>`) : ''}
  ${karta('', 'Verze a zálohy', html`
    <p class="small">Verze aplikace <b>${VERZE}</b> z ${datum(DATUM_VERZE)}${app.novaVerze ? html` · <b class="pos">k dispozici je ${app.novaVerze.verze}</b>` : ''}</p>
    <div class="hbtns">${app.novaVerze ? html`<button type="button" data-akce="app.aktualizovat">Aktualizovat na ${app.novaVerze.verze}</button>` : html`<button type="button" class="btn2" data-akce="app.kontrolaVerze">Zkontrolovat aktualizace</button>`}</div>
    ${!demo ? html`<h3>Zálohy tabulky</h3>
    <p class="muted small">Aplikace sama uloží kopii tvé tabulky na Disk při první práci s každou novou verzí a před každou změnou struktury tabulky. Ponechává posledních 10 záloh, starší přesune do koše na Disku (tam jsou ještě 30 dní).</p>
    ${ctx.ui.zalohy ? (ctx.ui.zalohy.length ? html`<div class="mlist">${ctx.ui.zalohy.map((z) => html`<div class="mrow"><span class="d">${new Date(z.createdTime).toLocaleDateString('cs-CZ')}</span>
        <span class="n">${z.name}${z.appProperties && z.appProperties.verze ? html`<span class="note">verze ${z.appProperties.verze}</span>` : ''}</span>
        <a class="btn2 slim" href="https://docs.google.com/spreadsheets/d/${z.id}/edit" target="_blank" rel="noopener">Otevřít</a></div>`)}</div>`
      : html`<p class="muted small">Zatím žádná záloha.</p>`) : ''}
    <div class="hbtns">${ctx.ui.zalohy ? '' : html`<button type="button" class="btn2" data-akce="nastaveni.zalohy">Zobrazit zálohy</button>`}
      <button type="button" class="btn2" data-akce="nastaveni.zalohovat">Zálohovat teď</button></div>
    <p class="note">Zálohy jsou kopie tabulky na tvém Disku. Když chceš některou použít místo současné, otevři ji a podívej se, jestli je v ní to, co chceš – postup je v návodu (Nastavení → Nápověda).</p>` : ''}`)}
  <p class="muted small center">Finance ${VERZE} · schéma dat v${c.schema_version || '?'}</p>`;
}

export const nastaveniAkce = {
  'nastaveni.napoveda': async (ctx) => { ctx.ui.napoveda = await nactiNavod(); window.scrollTo(0, 0); },
  'nastaveni.napovedaZpet': (ctx) => { ctx.ui.napoveda = null; window.scrollTo(0, 0); },
  'nastaveni.kontrola': (ctx) => { ctx.ui.kontrola = true; window.scrollTo(0, 0); },
  'nastaveni.zalohy': async (ctx, el, f, app) => { ctx.ui.zalohy = await app.store.zalohy(); },
  'nastaveni.zalohovat': async (ctx, el, f, app) => {
    await app.store.zalohuj('ručně', VERZE);
    ctx.ui.zalohy = await app.store.zalohy();
    ctx.zprava('Záloha je na tvém Disku.');
  },
  'nastaveni.moduly': async (ctx, el, f, app) => {
    const ids = MODULY.filter((m) => f['m_' + m.id]).map((m) => m.id);
    if (!ids.length) throw new Error('Nech zapnutý aspoň jeden modul.');
    const chybi = tabulkyProModuly(ids).filter((t) => !app.store.maTabulku(t));
    if (chybi.length && !ctx.potvrd('Do tabulky se přidají nové listy: ' + chybi.join(', ') + '. Nic stávajícího se nezmění. Pokračovat?')) return false;
    const zmeny = await app.store.zajistiSchema(tabulkyProModuly(ids));
    await app.store.nastav('moduly', ids);
    ctx.zprava('Moduly uloženy.' + (zmeny.length ? ' Přidáno: ' + zmeny.join('; ') + '.' : ''));
  },
  'nastaveni.zaklad': async (ctx, el, f, app) => {
    const cfg = {};
    if ('vyplata_den' in f) {
      const den = f.vyplata_den.trim() === '' ? null : Number(f.vyplata_den);
      if (den !== null && !(den >= 1 && den <= 31 && Number.isInteger(den))) throw new Error('Den výplaty musí být číslo 1–31.');
      const vyp = precti(f.vyplata_castka);
      if (vyp !== null && isNaN(vyp)) throw new Error('Výplata musí být číslo.');
      cfg.vyplata_den = den; cfg.vyplata_castka = vyp;
    }
    if ('dv_pocet' in f) {
      const dv = dalsiVyplatyZFormulare(f);
      const stare = Array.isArray(ctx.cfg.dalsi_vyplaty) ? ctx.cfg.dalsi_vyplaty : [];
      const prejmenovane = stare.filter((s) => dv.some((d) => d.id === s.id && d.nazev !== s.nazev));
      if (prejmenovane.length && !ctx.potvrd('Přejmenovat výplatu „' + prejmenovane[0].nazev + '“? Už zapsané platby zůstanou pod starým názvem (dál se počítají jako výplata).')) return false;
      if (dv.length || stare.length) cfg.dalsi_vyplaty = dv;
    }
    if ('ucet_vyplaty' in f) { cfg.ucet_vyplaty = f.ucet_vyplaty; cfg.ucet_sporici = f.ucet_sporici; }
    await app.store.nastavVice(cfg);
    ctx.ui.dvNova = false;
    ctx.zprava('Uloženo.');
  },
  'nastaveni.dvPridat': (ctx) => { ctx.ui.dvNova = true; },
  'nastaveni.dvOdebrat': async (ctx, el, f, app) => {
    const i = Number(el.dataset.hodnota);
    const stare = Array.isArray(ctx.cfg.dalsi_vyplaty) ? ctx.cfg.dalsi_vyplaty : [];
    if (i >= stare.length) { ctx.ui.dvNova = false; return; }
    if (!ctx.potvrd('Odebrat výplatu „' + stare[i].nazev + '“? Už zapsané platby zůstanou a dál se počítají jako výplata.')) return false;
    await app.store.nastav('dalsi_vyplaty', stare.filter((_, j) => j !== i));
    ctx.zprava('Výplata „' + stare[i].nazev + '“ odebrána.');
  },
  'nastaveni.katPridat': async (ctx, el, f, app) => {
    const k = pridejKategorii(ctx.kategorie(), f.nazev);
    await app.store.nastav('kategorie', k);
    ctx.zprava('Kategorie „' + String(f.nazev).trim() + '“ přidána.');
  },
  'nastaveni.katOdebrat': async (ctx, el, f, app) => {
    const nazev = el.dataset.hodnota;
    const k = ctx.kategorie().filter((x) => x !== nazev);
    if (!k.length) throw new Error('Nech aspoň jednu kategorii.');
    if (!(await ctx.potvrd('Odebrat kategorii „' + nazev + '“ z nabídky? Starší platby v ní zůstanou.'))) return false;
    await app.store.nastav('kategorie', k);
    ctx.zprava('Kategorie „' + nazev + '“ odebrána z nabídky.');
  }
};
