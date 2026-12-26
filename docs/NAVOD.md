# Návod – Finance domácnosti

Aplikace ti ukáže, kolik ti zbývá z výplaty, kam jdou peníze, jak se daří spoření a investicím a co tě čeká za platby. Funguje na mobilu i na počítači.

**Tvoje data jsou jen tvoje.** Ukládají se do Google tabulky na tvém vlastním Disku Google. Aplikace nemá žádný server ani databázi a provozovatel tvoje data nevidí.

## 1. Otevření a instalace na plochu

Otevři odkaz **https://lervaz.github.io/finance/**.

Aplikaci si můžeš přidat na plochu. Pak se otevírá jako běžná aplikace, bez adresního řádku.

- **Android (Chrome):** vpravo nahoře klikni na **⋮** a vyber **Přidat na plochu** (nebo **Nainstalovat aplikaci**). Potvrď **Přidat**.
- **iPhone (Safari):** dole klikni na ikonu **Sdílet** (čtvereček se šipkou nahoru), sjeď níž a vyber **Přidat na plochu**. Vpravo nahoře potvrď **Přidat**.
- **Windows (Chrome nebo Edge):** v adresním řádku vpravo klikni na ikonu **Nainstalovat** (monitor se šipkou), nebo v menu **⋮ / …** vyber **Aplikace → Nainstalovat tento web jako aplikaci**.

![Úvodní obrazovka](obrazky/navod-uvod.png)

## 2. Přihlášení přes Google

1. Klikni na **Přihlásit přes Google**. Stránka se přepne na Google.
2. Vyber svůj účet Google.
3. Google může napsat **„Google tuto aplikaci neověřil“**. Aplikace je zatím ve zkušebním provozu pro pozvané lidi. Klikni na **Pokračovat**.
4. Google ukáže, k čemu chce aplikace přístup. **Zaškrtni políčko u Disku Google** („zobrazit, upravit, vytvořit a smazat pouze konkrétní soubory na Disku Google, které s touto aplikací používáte“) a klikni na **Pokračovat**.
5. Stránka se vrátí zpátky do aplikace a jsi přihlášený.

**Co aplikace vidí a co ne:** vidí jen soubory, které sama založí – tedy svou tabulku „Finance – data“ a její zálohy. Tvoje ostatní soubory na Disku, e-maily ani fotky nevidí.

Přihlášení platí přibližně hodinu. Potom aplikace napíše, že přihlášení vypršelo – stačí znovu kliknout na **Přihlásit přes Google**, podruhé už se Google na nic neptá.

## 3. Výběr modulů a první vyplnění

Po prvním přihlášení tě provede průvodce:

1. **Co chceš sledovat?** Zaškrtni, co tě zajímá. Na začátek stačí **Účty**, **Útraty za měsíc** a **Trvalé platby**. Další moduly můžeš kdykoli zapnout v Nastavení.
2. **Kde máš peníze?** Napiš své banky a produkty (např. „Česká spořitelna, spořicí účet, stavební spoření“). Aplikace z toho založí účty.
3. **Základní čísla:** den výplaty, výše výplaty a zůstatky. Cokoli můžeš přeskočit a doplnit později.

Aplikace založí na tvém Disku tabulku **Finance – data**.

![Výběr modulů](obrazky/navod-moduly.png)

## 4. Každodenní používání

### Přehled

Na **Přehledu** je karta **Výplata** se dvěma čísly:

- **Minulé období** – kolik ti zbylo z minulé výplaty (nebo kolik jsi utratil navíc). Když za minulé období nemáš zapsané žádné platby, je tam jen „nejsou data“.
- **Zbývá z výplaty teď** – všechny příjmy (výplata i další příjmy) minus všechny trvalé platby období (i ty, které teprve odejdou) minus všechny ostatní platby. Když je v mínusu, musel jsi sáhnout do rezervy na spořicím účtu.

Klepnutím na kterékoli z obou čísel se ukáže **rozpis**: výplata, další příjmy, trvalé platby, ostatní výdaje a výsledek. Tlačítko **Otevřít období v Útratách** ukáže všechny platby toho období.

Pod tím jsou dva řádky:

- **po všech trvalých platbách** – výplata minus všechny trvalé platby období, nic dalšího. Změní se jen, když změníš trvalé platby.
- **na spořicí přibylo od výplaty** – převody na spořicí minus platby ze spořicího a dorovnání běžného účtu. Když máš běžný účet většinou na nule, je to „zbývá z výplaty“ plus trvalé platby, které ještě neodešly (ty peníze zatím leží na spořicím). Číslo se nemění, když přepíšeš zůstatek účtu ve Stavech. Když je číslo záporné, ukáže se jako **ze spořicího ubylo**. Bez nastaveného spořicího účtu se řádek neukazuje.

Dál tu najdeš čisté jmění, dlaždici **Účty** (běžné i spořicí účty dohromady), nejbližší platby a další karty podle zapnutých modulů.

![Přehled](obrazky/navod-prehled.png)

### Zůstatky účtů se počítají samy

Jednou zadej aktuální zůstatky všech účtů v **Zápis → Stavy**. Od toho dne si aplikace zůstatek každého účtu dopočítává sama:

- **platby** (výdaje) se odečtou z účtu, ze kterého platíš,
- **výplata** a jiné příjmy se přičtou,
- **převod na spořicí** se odečte z běžného a přičte na spořicí,
- **převod ze spořicího** (typ „Převod ze spořicího (není výdaj)“) se odečte ze spořicího a přičte na běžný – hodí se, když si peníze na běžný účet převádíš sám, třeba před trvalými platbami; výdaje se pak platí z běžného a útrata to není,
- **trvalé platby** se odečtou samy v den, kdy odchází (převod mezi účty jde z jednoho na druhý),
- **výnos dluhopisu** (pevný výnos) se přičte na účet, kam chodí.

**Výnos dluhopisu, který chodí různě.** Když banka posílá výnos pokaždé jiný den (třeba 15. nebo 18.), nastav u dluhopisu (Účty → dluhopis → Upravit) pole **Výnos chodí nejpozději**, třeba 20. Podle plánu se pak výnos připíše až ten den. Do té doby u dluhopisu vidíš „Výnos tento měsíc: čeká se“.
- **Přišel dřív:** klepni na **Zapsat výnos** a zadej skutečné datum a částku. Plán za ten měsíc se tím nahradí, nic se nepočítá dvakrát.
- **Nepřišel:** klepni na **Tento měsíc nepřišel**. Za tento měsíc se nic nepřipíše. Když pak přece jen přijde, zapiš ho přes Zapsat výnos. Omylem zmáčknuté jde vrátit tlačítkem **Zrušit „nepřišel“**.

Měsíce, za které výnos nezapíšeš, se počítají podle plánu.

**Když by běžný účet šel do mínusu**, chybějící částka se sama vezme ze **spořicího účtu**. Nákup, na který si posíláš peníze ze spořicího, tak zapíšeš jako obyčejný výdaj.

**Kolik na běžném účtu vždy nechat.** Když chceš mít na běžném účtu stále rezervu (třeba 500 Kč), nastav ji. Výdaj se pak z běžného účtu odečte jen nad tuto částku a zbytek se vezme ze spořicího. Příklad: na běžném je 800 Kč, nechávat 500 Kč, zaplatíš 450 Kč. Z běžného jde 300 Kč, ze spořicího 150 Kč a na běžném zůstane 500 Kč. Když je běžný účet pod touto částkou už sám od sebe (např. zadáš stav 300 Kč), aplikace ho nedoplňuje, jen další výdaje jdou celé ze spořicího. Nastavíš to dvěma způsoby:
- na **Přehledu** klepni v dlaždici Účty na běžný účet (pod ním je „vždy nechat …“ nebo „nastavit, kolik na účtu nechat“). Otevře se účet s políčkem, zadej částku a Uložit,
- nebo v **Nastavení → Výplata a účty → Na běžném účtu vždy nechat**.

Prázdné políčko nebo 0 znamená jako dřív: až do nuly. Funguje to jen s nastaveným hlavním spořicím účtem.

Když se zůstatek s bankou rozejde, přepiš ho v **Zápis → Stavy** a počítá se dál od nového čísla. V **Účtech** u každého účtu vidíš, od jakého stavu se počítá a co se od té doby přičetlo nebo odečetlo.

### Zápis výplaty a plateb

Nahoře (na mobilu dole) klikni na **Zápis**. Vyber **Typ**, napiš **Za co**, **Částku**, **Datum**, vyber účet a klikni na **Přidat**.

- **Výdaj (platba)** – nákup nebo platba. Vyber účet, ze kterého platíš (předvyplněný je účet, kam chodí výplata).
- **Převod na spořicí** – poslání peněz na spořicí účet. **Není to útrata.**
- **Příjem (výplata apod.)** – výplata. Když ji zapíšeš, začne nové období a „Zbývá z výplaty teď“ začne od celé výplaty. Výplatu zapíšeš nejrychleji tlačítkem **Zapsat výplatu** na kartě Výplata.

Pokud výplatu nezapíšeš, aplikace po výplatním dni počítá s očekávanou výplatou a označí ji jako **odhad**. (Do zůstatku účtu se odhad nepřičte – ten se změní, až výplatu zapíšeš.)

**Den výplaty:** v **Nastavení → Výplata a účty** zadej **nejzazší den hlavní výplaty** (třeba 20.). Aplikace počítá s tím, že výplata přijde ten den. Když přijde dřív (nejvýš o 15 dní), zapiš ji – tím dnem skončí staré období a začne nové. (Když den v Nastavení nevyplníš, počítá se podle dne poslední zapsané výplaty.)

**Částka výplaty (odhad):** dokud výplata v období nepřijde, počítá se s částkou **poslední zapsané výplaty**; dokud žádnou zapsanou nemáš, s obvyklou částkou z Nastavení. Pod poli je napsané, z čeho se právě počítá.

**Dvě práce:** v Nastavení klikni na **+ Další výplata** a vyplň název (třeba zaměstnavatele), nejzazší den a obvyklou částku. Příjem z druhé práce pak zapisuj (nebo v importu označ) s kategorií **„Výplata – název“**. Dlaždice Výplata ukáže součet všech výplat a v rozpisu je uvidíš zvlášť; výplata, která ještě nepřišla, se počítá odhadem. Období od výplaty do výplaty se řídí jen hlavní výplatou.

![Zápis platby](obrazky/navod-zapis.png)

### Útraty

Záložka **Útraty** ukazuje období od výplaty do výplaty: příjmy, trvalé platby (co už odešlo a co čeká), další platby a převody a kam šly peníze podle kategorií. Nahoře můžeš přepnout na starší období.

![Útraty](obrazky/navod-utraty.png)

**Za co jsem utratil** – koláč výdajů podle kategorií. V poli **Období** vyber toto nebo minulé období, poslední 3 nebo 12 měsíců, tento rok, nebo **Vlastní období…** a zadej datum **Od** a **Do**. Trvalé platby jsou v koláči dohromady jako jedna položka „Trvalé platby“, převody na spořicí se nepočítají.

Když klepneš na kategorii v seznamu (nebo na výseč koláče), nebo ji vybereš v poli **Kategorie**, ukážou se pod koláčem všechny její platby v daném období – nejnovější nahoře. Tak dohledáš třeba všechna tankování za rok. Výběr zrušíš odkazem **zrušit výběr**.

**Výplata a další příjmy:** výplata od zaměstnavatele je na kartě zvlášť a pod ní **Další příjmy** (dárky, prodej, přivýdělek…). Druh příjmu vybereš při zápisu v poli **Kategorie**. Pro „Zbývá z výplaty“ se počítají všechny příjmy dohromady minus všechny výdaje.

**Pravidelný příjem** (třeba 1 000 Kč každý měsíc od někoho): v **Zápis → Trvalé platby** klikni na **+ Přidat**, jako **Typ** vyber **Příjem**, zvol **Druh příjmu** (nebo **+ Nová kategorie…**), den v měsíci a účet, kam chodí. V každém období se pak počítá do **Dalších příjmů** a u dlaždice uvidíš, jestli už **přišlo**, nebo **čeká**. V den, kdy má přijít, se ukáže i v seznamu **Další platby a převody** se štítkem **trvalý příjem** (jen příjmy na účet, kam chodí výplata). Když ten samý příjem zapíšeš i ručně nebo přijde z importu banky (stejná částka, do 3 dnů), počítá se jen jednou.

**Platí od:** každá trvalá platba (výdaj i příjem) má datum **Platí od**. Do období, zůstatků účtů a nejbližších plateb se počítá až od tohoto data, takže se neodečítá v měsících, kdy ještě nechodila. U nové trvalé platby je předvyplněný dnešek, u trvalé platby z importu banky datum první takové platby ve výpisu. Starší trvalé platby mají pole prázdné a počítají se ve všech obdobích – klepni na ně v **Zápis → Trvalé platby** a datum doplň.

**Klikací dlaždice:** klepni na dlaždici **Výplata**, **Další příjmy**, **Trvalé platby** nebo **Ostatní výdaje** a pod dlaždicemi se ukáže seznam jen těchhle plateb (u příjmů i součty podle druhu). Seznam zavřeš odkazem **zavřít** nebo dalším klepnutím na dlaždici.

### Úprava a smazání platby

Klepni na kteroukoli zapsanou platbu (v Útratách nebo v Zápisu v posledních pohybech). Otevře se **Upravit platbu**, kde změníš kategorii, popis, částku, datum, typ i účet a klikneš na **Uložit změny**. Tlačítkem **Smazat** platbu odstraníš (aplikace se nejdřív zeptá).

Chybí ti kategorie (třeba „Pes“)? V poli **Kategorie** vyber **+ Nová kategorie…**, napiš název a ulož. Kategorie se přidá do nabídky – u výdajů do kategorií výdajů, u příjmů do druhů příjmů.

### Vlastní kategorie

Kategorie, které se nabízejí při zápisu platby, si upravíš v **Nastavení → Kategorie výdajů**: do pole **Nová kategorie** napiš název (třeba „Auto“) a klikni na **+ Přidat kategorii**. Křížkem u kategorie ji odebereš z nabídky – starší platby v ní zůstanou a v grafech se dál ukazují.

### Stavy účtů a investic

V **Zápis → Stavy** jednou za čas (třeba na konci měsíce) přepiš hodnoty investic a podle potřeby i zůstatky účtů, aby seděly s bankou. Z nich se počítá změna za měsíc a zisk.

**Zadané stavy účtů:** pod formulářem je seznam všech zadaných stavů účtů, nejnovější nahoře. U každého vidíš datum, účet, částku, odkud stav je a kdy jsi ho zapsal. Stav, od kterého se zůstatek účtu teď počítá, má štítek **počítá se od něj**. Když je stav špatně, smaž ho **křížkem ×**. Aplikace se nejdřív zeptá, pak řádek z tabulky odstraní a zůstatek se bude počítat od předchozího stavu. Stejný seznam, jen pro jeden účet, otevřeš v **Účty** u účtu tlačítkem **Zadané stavy**.
Tip: když jsi převod mezi svými účty zapsal jako stavy (třeba +2000 na běžném a −2000 na spořicím), smaž oba stavy a zapiš místo nich v Zápis → Platby **Převod ze spořicího (není výdaj)** s tím datem.

**Začátek od výplaty:** když chceš začít znovu (např. po smazání dat), zapiš výplatu a **nejdřív všechny platby** od výplaty do dneška, **až potom** zadej dnešní stavy účtů a fondu. Platby zapsané před stavem se odečtou jen od výplaty v Útratách, ne z účtů (v zůstatku z banky už jsou). Co zapíšeš po zadání stavu, se už z účtu odečítá.

### Fondy – ČSOB Drobné

Pro službu ČSOB Drobné (zaokrouhlování plateb do fondu). Zapni modul **Fondy – ČSOB Drobné** v Nastavení → Moduly a pak otevři **Plány → Fondy**:

1. Vyber **+ nový fond…**, nech název (např. ČSOB Velmi opatrný zodpovědný) a zadej **aktuální částku ve fondu**.
2. Vyber **účet**, ze kterého platíš kartou, a do **Nastřádáno teď** opiš, kolik je v ČSOB Smart nastřádáno (např. 185,40). Klepni na **Zapnout Drobné**.

Zaokrouhlují se jen platby **zapsané až po uložení** – starší (i dnešní zapsané předtím) už jsou ve stavu ze Smartu. Při každém dalším uložení nastavení se začíná od čísla v poli Nastřádáno teď.

Od toho dne se každý výdaj z účtu zaokrouhlí nahoru na celých 20 Kč (trvalé platby, převody a příjmy ne). Rozdíl se **hned odečte z účtu** a v Útratách je jako kategorie „Drobné do fondu“. V modulu vidíš **Střádá se X / 300 Kč**. Jakmile se nastřádá 300 Kč, přidá se 300 Kč do fondu a zbytek se střádá dál.

- Částku ve fondu občas přepiš podle ČSOB Smart (**Přepsat aktuální částku**, nebo Zápis → Stavy). Od toho dne se převody přičítají k nové částce.
- Platba „ČSOB Drobné“ z výpisu banky se při importu nenabízí a ručně zapsaná se nepočítá – drobné jsou už odečtené po kouskách.
- Výpočet je odhad podle zapsaných plateb. Banka zaokrouhluje jen platby kartou, takže se může trochu lišit.

### Rozložení dlaždic

Na Přehledu, Účtech, Útratách i Plánech klikni na **Upravit rozložení**. Dlaždice pak můžeš přetahovat za úchyt **⠿**, měnit jim velikost za roh **◢** a skrýt je křížkem. Nakonec klikni na **Hotovo**.

## 5. Zámek, odhlášení a ztráta telefonu

**Zámek otiskem nebo PINem:** v **Nastavení → Vzhled a zabezpečení** klikni na **Zapnout zámek otiskem / PINem**. Když se pak k aplikaci vrátíš po víc než dvou minutách, odemkneš ji otiskem prstu, obličejem nebo PINem zařízení.

![Zámek](obrazky/navod-zamek.png)

**Odhlášení:** vpravo nahoře je ikona **Odhlásit** (dveře se šipkou), hned vedle ozubeného kolečka. Data v tabulce zůstanou, jen se aplikace na tomto zařízení odhlásí.

**Když ztratíš telefon:**

1. Na počítači otevři **https://myaccount.google.com/permissions** a přihlas se.
2. Najdi aplikaci **Finance** a klikni na **Odebrat přístup**.
3. Přihlášení na ztraceném telefonu stejně vyprší nejpozději do hodiny a bez tvého účtu Google se znovu nepřihlásí.

Tvoje data zůstávají v tabulce na tvém Disku. Na novém telefonu se jen znovu přihlásíš.

## 6. Napojení banky

Aplikace se k bance nepřipojuje. Bezplatné automatické stahování plateb české banky soukromým osobám neumožňují, proto se platby a zůstatky zapisují ručně (Zápis → Platby a Zápis → Stavy), nebo je nahraješ z exportu banky.

### Import z banky (soubor CSV)

Zatím umí **ČSOB**. Soubor si stáhneš na počítači: přihlas se do internetového bankovnictví ČSOB, otevři pohyby na účtu, vyber období a klikni na **Export → CSV**. V mobilní aplikaci banky tahle volba není.

1. V aplikaci otevři **Zápis → Import z banky** a vyber stažený soubor. Soubor se přečte jen v tvém zařízení a nikam se neposílá.
2. Ukáže se **náhled**. Nic se zatím neukládá.
3. V poli **Účet v aplikaci** vyber, kam platby patří, nebo **+ Založit nový účet** (banka se předvyplní). Aplikace si zapamatuje číslo účtu a příště účet vybere sama.
4. Projdi platby. U výdajů můžeš změnit kategorii (kategorie banky se převedou na tvoje). U **příjmů** vyber, jestli je to **Výplata** (od zaměstnavatele), nebo jiný příjem (dar, prodej…). Stačí to u jedné platby – stejný příjem z dalších měsíců se přepne s ní. Předem **odškrtnuté** jsou platby, které už v aplikaci máš (dřív naimportované nebo ručně zapsané se stejnou částkou – výdaj až 5 dní před zaúčtováním v bance, protože platby kartou banka zaúčtuje později), trvalé platby, které aplikace počítá sama, a převody mezi tvými účty. Důvod je napsaný u každé.
5. **Návrh trvalých plateb:** trvalé příkazy, inkasa a platby, které se opakují každý měsíc, můžeš zaškrtnout a uloží se jako trvalé platby. Jejich jednotlivé platby se pak nezapíšou, aby se nepočítaly dvakrát.
6. Nech zaškrtnuté **Uložit zůstatek z banky** – zůstatek účtu pak sedí přesně s bankou a dál se od něj počítá. Výpis obsahuje jen **zaúčtované** platby – platby kartou, které banka teprve blokuje, v něm (ani v zůstatku) nejsou. Zapiš je ručně, nebo se natáhnou s dalším výpisem.
7. Klikni na **Uložit** a potvrď.

Stejný soubor (nebo překrývající se období) můžeš nahrát znovu – co už je uložené, se znovu nezapíše.

**Chceš import udělat znovu načisto?** V **Účtech** rozklikni účet a klikni na **Smazat i s daty**. Aplikace napíše, kolik plateb, stavů a trvalých plateb smaže, a po potvrzení je smaže i s účtem. U účtu výplaty se zvlášť zeptá i na platby zapsané bez vybraného účtu. Předtím uloží zálohu tabulky na Disk. Pak můžeš soubor nahrát znovu a založit účet nový.

Banky a produkty si můžeš rychle založit z jejich názvů v **Nastavení → Kde máš peníze?**.

Kdo měl verzi 1.3.0 a zapnul v ní modul Napojení na banku, má v tabulce prázdné listy `banka_ucty` a `banka_pohyby`. Aplikace si jich nevšímá. Můžeš je smazat (v tabulce pravým tlačítkem na záložku listu → Smazat).

## 7. Aktualizace a zálohy

- Když vyjde nová verze, aplikace ukáže dole lištu **„Je k dispozici nová verze“**. Klikni na **Aktualizovat**.
- Při každé nové verzi a před každou změnou struktury tabulky aplikace sama uloží **kopii tabulky** na tvůj Disk (posledních 10). Najdeš je v **Nastavení → Verze a zálohy → Zobrazit zálohy**.
- **Ruční záloha:** když všechno sedí, napiš do **Poznámka k ruční záloze** třeba „všechno sedí“ a klepni na **Uložit zálohu teď**. Ruční zálohy se samy nemažou.
- **Návrat k záloze:** v seznamu záloh klepni u zálohy na **Vrátit se**, napiš **OBNOVIT** a potvrď. Všechna data i nastavení se nahradí obsahem zálohy. Současný stav se předtím uloží jako další (ruční) záloha, takže se dá vrátit i návrat.
- Zálohu můžeš také jen **Otevřít** v Google tabulkách a podívat se, co v ní je.

### Smazání a vrácení dat

V **Nastavení → Smazání a vrácení dat**:

- **Vrátit zápisy k datu** – smaže platby a zadané stavy účtů s datem od vybraného dne dál (včetně). V poli **Smazat od** vyber **poslední výplatu**, nebo **vybraný den** (nejvýš měsíc zpátky). Aplikace napíše, kolik toho smaže, a před smazáním se zeptá. Trvalé platby, účty a nastavení zůstanou. Pak můžeš platby zapsat znovu nebo je znovu nahrát z banky.
- **Smazat všechna data** – smaže účty, platby, stavy, trvalé a roční platby, investice a vše ostatní. Nastavení (moduly, výplata, kategorie) zůstane, jen se zruší výběr účtu výplaty, spořicího účtu a Drobných (účty jsou smazané) – po novém založení účtů je vyber znovu v Nastavení. Pro jistotu musíš do políčka napsat slovo **SMAZAT**.

Před každým smazáním se uloží záloha tabulky na Disk (viz výše), takže se k datům dá vrátit.

## 8. Časté potíže

- **„Google nepovolil přístup k souborům aplikace“** (nebo „Request had insufficient authentication scopes“) – při přihlášení nebylo zaškrtnuté políčko u Disku Google. Přihlas se znovu a políčko zaškrtni.
- **„Přístup zablokován“ / „aplikace nedokončila ověření“** – tvůj účet Google ještě není mezi pozvanými testery. Napiš provozovateli e-mail, kterým se přihlašuješ.
- **„Přihlášení vypršelo“** – přihlášení platí asi hodinu. Klikni na **Přihlásit přes Google**.
- **Čísla nesedí** – zkontroluj v **Útraty**, jestli je zapsaná výplata a jestli převody na spořicí nejsou zapsané jako výdaje. Pozor: co zapíšeš v jiné aplikaci nebo jinde, sem se samo nedostane.
- **Nejde se přihlásit v prohlížeči s blokováním** – aplikace se přihlašuje přepnutím stránky na Google, takže blokování vyskakovacích oken ani cookies třetích stran nevadí. Když přesto nejde, zkus jiný prohlížeč a napiš provozovateli.
- **Do tabulky můžeš nahlížet i psát ručně** (Nastavení → Data a účet Google → otevřít v Google tabulkách). Jen nepřejmenovávej listy a neměň první řádek s názvy sloupců.
