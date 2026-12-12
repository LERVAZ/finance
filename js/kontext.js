/* Kontext pro moduly: data, nastavení a sdílené výpočty. Používá ho aplikace i testy. */
import { KATEGORIE_VYCHOZI, KATEGORIE_PRIJMU_VYCHOZI } from './texty.js';
import { klicObdobi, kalendarVyplat, posledniVyplata, kategorieDalsiVyplaty } from './vypocty/obdobi.js';
import { souhrnObdobi } from './vypocty/utraty.js';
import { prehledUctu } from './vypocty/ucty.js';
import { vypoctiZustatky, beznyMinimum } from './vypocty/zustatky.js';
import { pridejDny } from './vypocty/datumy.js';
import { zapnute } from './moduly/registr.js';
import { vypoctiDrobne, jeInvesticeDrobnych } from './vypocty/drobne.js';

export function vytvorKontext({ store, dnes, ui = {}, zprava = () => {}, potvrd = () => true, prejdi = () => {} }) {
  const s = store;
  const cfg = s ? s.config : {};
  const moduly = s ? zapnute(cfg) : [];
  const ids = moduly.map((m) => m.id);
  const cache = {};
  const ctx = {
    store: s, cfg, moduly, dnes, ui, pamet: {},
    zapnuto: (id) => ids.includes(id),
    data: (tab) => (s && s.data[tab]) || [],
    /** Poslední zapsaná výplata (do dneška) – { datum, castka, den } nebo null. */
    posledniVyplata: () => (cache.pv !== undefined ? cache.pv : (cache.pv = posledniVyplata(ctx.data('pohyby'), cfg.vyplata_castka, dnes))),
    /** Očekávaná výplata: částka poslední zapsané výplaty, dokud žádná není, tak z Nastavení. */
    vyplataCastka: () => { const p = ctx.posledniVyplata(); return p && p.castka ? p.castka : Number(cfg.vyplata_castka) || 0; },
    /** Výplatní den: nejzazší den z Nastavení; když tam není, den poslední zapsané výplaty. */
    vyplataDen: () => { const d = Number(cfg.vyplata_den) || 0; if (d >= 1 && d <= 31) return d; const p = ctx.posledniVyplata(); return p ? p.den : 1; },
    /** Další výplaty z Nastavení (druhá práce): [{ id, nazev, den, kategorie, castka (poslední zapsaná, jinak z Nastavení), nastaveno, posledni }]. */
    dalsiVyplaty: () => cache.dv || (cache.dv = (Array.isArray(cfg.dalsi_vyplaty) ? cfg.dalsi_vyplaty : []).filter((d) => d && String(d.nazev || '').trim()).map((d) => {
      const kategorie = kategorieDalsiVyplaty(d.nazev);
      const posledni = posledniVyplata(ctx.data('pohyby'), 0, dnes, kategorie);
      return { ...d, kategorie, nastaveno: Number(d.castka) || 0, posledni, castka: posledni && posledni.castka ? posledni.castka : Number(d.castka) || 0 };
    })),
    /** Nastavení s očekávanou výplatou a dnem podle poslední výplaty – pro výpočty, které berou cfg. */
    cfgVypocty: () => cache.cfgV || (cache.cfgV = { ...cfg, vyplata_castka: ctx.vyplataCastka(), vyplata_den: ctx.vyplataDen() }),
    /** Výplatní den + data zapsaných výplat – období začíná dnem, kdy výplata skutečně přišla. */
    kalendar: () => cache.kal || (cache.kal = kalendarVyplat(ctx.vyplataDen(), ctx.data('pohyby'), ctx.vyplataCastka())),
    kategorie: () => (Array.isArray(cfg.kategorie) && cfg.kategorie.length ? cfg.kategorie : KATEGORIE_VYCHOZI),
    /** Druhy příjmů; hned za „Výplata“ další výplaty z Nastavení („Výplata – název“). */
    kategoriePrijmu: () => {
      const z = Array.isArray(cfg.kategorie_prijmu) && cfg.kategorie_prijmu.length ? cfg.kategorie_prijmu : KATEGORIE_PRIJMU_VYCHOZI;
      const dalsi = ctx.dalsiVyplaty().map((d) => d.kategorie).filter((k) => !z.includes(k));
      if (!dalsi.length) return z;
      const i = z.indexOf('Výplata');
      return i < 0 ? [...dalsi, ...z] : [...z.slice(0, i + 1), ...dalsi, ...z.slice(i + 1)];
    },
    /** ČSOB Drobné (modul Fondy): výpočet k dnešku, nebo null, když modul není zapnutý nebo nastavený. */
    drobne: () => (cache.dr !== undefined ? cache.dr : (cache.dr = ids.includes('drobne') ? vypoctiDrobne({ pohyby: ctx.data('pohyby'), historie: ctx.data('investice_historie'), cfg, dnes }) : null)),
    /** Investice Drobných z výpisu – nepočítá se (drobné jsou odečtené po kouskách). */
    vynechatPohyb: () => { const v = ctx.drobne(); return v ? (p) => p.typ === 'Výdaj' && p.datum >= v.n.od && jeInvesticeDrobnych(p) : null; },
    /** Zůstatky dopočítané od posledního zadaného stavu k datu (Map id → { zustatek, kotva, zmeny, dorovnano }). */
    zustatky: (kDatu = dnes) => cache['z' + kDatu] || (cache['z' + kDatu] = vypoctiZustatky({
      ucty: ctx.data('ucty').filter((u) => u.id), stavy: ctx.data('stavy'),
      pohyby: ids.includes('utraty') ? ctx.data('pohyby') : [],
      trvale: ids.includes('trvale') ? ctx.data('trvale_platby') : [],
      dluhopisy: ids.includes('dluhopis') ? ctx.data('dluhopisy') : [], dluhopisVynosy: ctx.data('dluhopis_vynosy'),
      drobne: ctx.drobne() ? ctx.drobne().drobne : [], vynechat: ctx.vynechatPohyb(),
      cfg: ctx.cfgVypocty(), dnes: kDatu })),
    /** Zůstatek účtu k datu (dopočítaný, nebo poslední zadaný stav), nebo null. */
    zustatekUctu: (id, kDatu = dnes) => { const v = ctx.zustatky(kDatu).get(id); return v && v.kotva ? v.zustatek : null; },
    uctyPrehled: () => cache.ucty || (cache.ucty = ctx.data('ucty').filter((u) => u.aktivni !== false && u.id)
      .map((u) => prehledUctu(u, ctx.data('stavy'), dnes, ctx.zustatky().get(u.id), ctx.zustatky(pridejDny(dnes.slice(0, 8) + '01', -1)).get(u.id)))),
    obdobi: (klic) => cache['o' + klic] || (cache['o' + klic] = souhrnObdobi({
      klic, vyplataDen: ctx.kalendar(), dnes,
      trvale: ids.includes('trvale') ? ctx.data('trvale_platby') : null,
      pohyby: ctx.data('pohyby'), ucetVyplaty: cfg.ucet_vyplaty || '', vyplataOcekavana: ctx.vyplataCastka(), dalsiVyplaty: ctx.dalsiVyplaty(),
      drobne: ctx.drobne() ? ctx.drobne().drobne : [], vynechat: ctx.vynechatPohyb(),
      beznyMinimum: beznyMinimum(cfg),
      zustatekBezneho: cfg.ucet_vyplaty ? (d) => ctx.zustatekUctu(cfg.ucet_vyplaty, d) : null })),
    zprava, potvrd, prejdi
  };
  ctx.aktualniKlic = klicObdobi(dnes, ctx.kalendar());
  return ctx;
}
