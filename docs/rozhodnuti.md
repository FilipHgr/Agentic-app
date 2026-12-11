# Deník rozhodnutí

Rozhodnutí vlastníka z chatu, která nejsou zapsaná jinde (v issue, v `CLAUDE.md`
ani ve skills). Každá session ho čte přes `CLAUDE.md`. Nové rozhodnutí přidej
jako jeden řádek s datem a případně číslem issue, nic nemaž. Když rozhodnutí
změní starší, napiš nové a u starého doplň „(nahrazeno)“.

## Spolupráce

- 2026-11-02 Úkoly se nevedou v YouTracku, ale v GitHub issues. Navrhuje je
  Claude, vlastník je schvaluje „ok“ v chatu.
- 2026-11-02 Uzavření sprintu a otevření PR Claude nenavrhuje, dělá je jen na
  výslovný pokyn vlastníka.
- 2026-11-03 Odpovídej stručně.
- 2026-11-03 Vlastník hru zkouší i na telefonu (iPhone se Safari, Samsung
  s Chromem), nejen na iPadu.
- 2026-11-04 Noční práce: večer vlastník schválí 2–3 issues (u vzhledu po
  obrázcích), Claude je v noci udělá celé včetně kontrol, commitu a pushe do
  sprintu. Otázku, kterou musí rozhodnout vlastník, Claude neodhaduje, úkol
  odloží a pokračuje dalším. Ráno shrnutí s náhledem. Vlastník vstává v 7:00
  (čas Praha), shrnutí má být připravené do té doby.
- 2026-11-04 Číselník do 20 na telefonu na výšku je 5 × 5 (#56).

## Hra

- 2026-11-02 Odpověď se zadává číselníkem 0 až zvolený rozsah, ne výběrem ze
  tří čísel. Ze tří čísel šlo výsledek uhodnout (#30).
- 2026-11-02 Nápověda s tečkami se ukáže po 2. chybě. Tečky jsou velké, po pěti
  v řadě a každé číslo má svou barvu (#30).
- 2026-11-02 Hvězdička se dává za každý vyřešený příklad, i s nápovědou. Po
  deseti přijde oslava (#31).
- 2026-11-02 Sovička se ruší. Hlavní postavičky jsou Hvězdík, Robík
  a Plamínek, střídají se po každé oslavě a začíná Hvězdík (#33). (nahrazeno)
- 2026-11-03 Hra na celou obrazovku a rozložení na výšku: implementace se
  vlastníkovi nelíbila, vráceno a odloženo (#34). Znovu nenavrhovat bez
  upřesnění od vlastníka. (nahrazeno)
- 2026-11-03 Automatická obtížnost zamítnuta (#35). Místo ní je nastavení pro
  rodiče (#36).
- 2026-11-03 Nastavení pro rodiče: kolečko v pravém horním rohu celé
  obrazovky (mimo herní plochu), velikost 76 px, otevře se podržením 2 s (#36).
  (podržení 2 s nahrazeno)
- 2026-11-04 Kolečko nastavení se otevře podržením 1 s místo 2 s, 2 s byly
  pro rodiče moc dlouho (#36).
- 2026-11-04 Výjimka: při prvním spuštění (bez platného uloženého nastavení)
  se nastavení otevře samo s nápovědou pro rodiče, jinak jen podržením
  kolečka (#48).
- 2026-11-04 Nápověda dvěma texty vedle ✓ (#48) se vlastníkovi nelíbí. Místo
  ní interaktivní průvodce nastavením: nejdřív otázka, podle které průvodce
  nastavení předvyplní, pak krok za krokem projde řady s radami. Jen při
  prvním spuštění, automatické otevření z #48 zůstává. „Musí to být fakt
  dobré.“
- 2026-11-04 Průvodce schválen jako #49: otázka na třídu (ne věk), 5 kroků
  s radami pro rodiče, u 2. třídy a výš předvyplněná tužka (vědomě, i když
  rozpoznávání dětského písma zatím nikdo neměřil). (otázka na třídu nahrazena)
- 2026-11-04 Otázka na třídu v průvodci zrušena (vlastník: zbytečná). Průvodce
  má 4 kroky (tři řady a shrnutí), výchozí nastavení, jednu radu na řadu, bez
  Přeskočit. Scénář má 4 věty (#49, #50).
- 2026-11-04 Hlasový dabing průvodce nastavením: dospělý hlas (ne
  postavička), v průvodci nejde vypnout, texty se upraví pro mluvení.
  Nahrávky mp3 jsou předem v repozitáři, hra je nikde nestahuje. Všechny
  vytvoří najednou skript přes ElevenLabs, který vlastník spustí u sebe
  se svým klíčem.
- 2026-11-04 Dabing rozdělen na dva úkoly: nejdřív skript s texty pro
  mluvení, pak přehrávání. Nahrávky se mají načítat postupně (lazy loading),
  aby se stahování rozložilo v čase.
- 2026-11-04 Průvodce na 1. kroku zatím nemluví sám (Safari pustí zvuk až po
  dotyku). Vyřeší to budoucí úvodní menu s výběrem her: menu a hry musí být
  jedna stránka, aby ťuknutí v menu odemklo zvuk. Pak průvodce promluví hned
  (#51). Menu je výjimka z „žádné menu“ v CLAUDE.md, až ho vlastník zadá.
- 2026-11-04 Psaní prstem při rozsahu do 10 má dál dvě okénka (kvůli výsledku
  10), vlastník to nechává (#42).
- 2026-11-04 Nový vzhled celé hry „Apple style“: světlé pozadí #F5F5F7,
  systémové písmo (-apple-system), tmavý text #1D1D1F, šedý otazník,
  plné malé hvězdičky, tlačítka s čísly světle modrá #E5F0FF s okrajem
  #B8D6FF a modrými tučnými číslicemi #0062CC (varianta A3 z návrhů).
- 2026-11-04 Hra má jít dobře hrát i na mobilu, na šířku i na výšku, každé
  s vlastním rozložením. Na telefonu jsou dnes moc malé hvězdičky, moc velké
  kolečko nastavení a malá plocha na psaní. Tím se otevírá odložené #34.
- 2026-11-04 Na telefonu na šířku má číselník do 10 tvar 4 × 3 a tečky
  nápovědy zůstávají po pěti v řadě jako na iPadu (#54, #30). (číselník 4 × 3 nahrazen)
- 2026-11-04 Telefon na šířku podle návrhu V2: nahoře hvězdičky, uprostřed
  postavička s příkladem, dole přes šířku číselník (do 10 jako 6 + 5). Tečky
  nápovědy vedle příkladu, po pěti v řadě. Výjimka z 64 px: ťukací plocha
  tečky na telefonu smí mít 48 px, jinak se nevejde (#54, #43).
- 2026-11-04 Psaní do 5 na nejnižších telefonech: okénko smí mít 180 px místo
  200 px, rozložení zůstane jednotné (příklad pod hvězdičkami) (#54).
- 2026-11-04 Telefon na výšku podle návrhu P2: nahoře hvězdičky, postavička
  vedle příkladu, tečky nápovědy pod příkladem, dole číselník ve 3 sloupcích
  (velká tlačítka u palce), při psaní dvě okénka vedle sebe a pod nimi smazat a ✓.
- 2026-11-04 Nastavení a průvodce na telefonu podle obrázků S: na šířku řady
  vlevo s popisky, ✓ (u průvodce rada a tlačítka) vpravo; na výšku řady pod
  sebou jako na iPadu, ✓ nebo tlačítka průvodce dole u palce.
- 2026-11-03 Vracení příkladů, ve kterých se dítě spletlo, zamítnuto (návrh
  neprošel kontrolou, vlastník zvolil jiný úkol). Neopakovat.

- 2026-11-03 Psaní odpovědi prstem: bude to volba v nastavení pro rodiče
  (číselník zůstane), rozpoznané číslo dítě před vyhodnocením potvrdí nebo
  přepíše. Rozpoznávání jen v zařízení, bez cizích serverů.
- 2026-11-03 Sada tahů pro ověření rozpoznávání: nejdřív veřejná sada (např.
  UCI Pen-Based Digits, CC BY 4.0), vlastní tahy vlastníka později. Úkol psaní
  prstem zůstává vcelku (nedělit na rozpoznávání a psaní ve hře).

## Repozitář a prostředí

- 2026-11-03 Soubory agentů v `.claude/agents/` se neformátují Prettierem,
  zůstávají přesně v podobě od vlastníka (`.prettierignore`).
- 2026-11-03 V cloudu funguje `gh` jen na vyhledávání a adresy `*.workers.dev`
  jsou blokované. Issues se tam čtou přes GitHub nástroje a náhled ověřuje
  vlastník.
- 2026-11-04 Pravidla „ask“ v `.claude/settings.json` zrušena, vlastníka
  obtěžovaly dotazy na povolení. Pravidla „deny“ (hlavní větve, force push,
  deploy, `.env`) zůstávají.
- 2026-11-05 Vlastník nechává: na telefonu na výšku vyhrazené místo pro
  nápovědu i bez nápovědy (#56), čísla ve volbách nastavení netučná (#59)
  a okénko na psaní po výpadku stahování až od dalšího příkladu (#58).
- 2026-11-05 Rozšíření projektu: úvodní menu s výběrem her. Hry jsou
  samostatné části (vlastní kód i testy, navzájem se neovlivňují), společné
  věci ve sdílené části. Práce na menu nebo nové hře pouští jen její testy.
- 2026-11-05 Nastavení pro rodiče (kolečko) má každá hra vlastní, menu
  nastavení nemá. Dnešní hra se jmenuje „Počítání“. Rozšíření se dělá
  v novém sprintu 3, který se založí až po sloučení PR sprintu 2.
- 2026-11-05 Postavičky (Hvězdík, Robík, Plamínek) se z celého projektu
  odstraní. V Počítání místo nich nic, příklad se zvětší, oslava jen
  s konfetami. Nahrazuje rozhodnutí z #33 a pravidlo o postavičkách v CLAUDE.md.
  (zákaz postaviček v obrázcích nahrazen)
- 2026-11-05 Úvodní menu bude robustní a her bude hodně: výběr her, profily,
  jazyk a zatím neurčené další volby (v menu jen jako zástupné prvky). (zástupné prvky nahrazeny)
- 2026-11-05 Profil dítěte: přezdívka (nemusí být skutečné jméno) a barva
  nebo obrázek, uložené jen v zařízení. Každý profil má vlastní postup
  a nastavení her.
- 2026-11-05 Víc jazyků: připravit prostředí, aby šlo snadno přidávat texty
  i nahrávky dalších jazyků. Výjimka z „texty ve hře česky“ v CLAUDE.md.
- 2026-11-05 Vlastník plánuje paywall a předplatné. Projekt se má připravit,
  aby šlo předplatné spravovat (které hry jsou odemčené). Skutečné placení
  zatím ne: potřebuje cizí službu a změnu pravidel o soukromí v CLAUDE.md,
  rozhodne se samostatně.
- 2026-11-05 Vzhled menu podle návrhu B: nahoře profil (barevné kolečko
  s písmenem a přezdívkou), vpravo jazyk a zástupná tlačítka, vlevo kategorie
  (na telefonu nahoře v řadě), vedle mřížka dlaždic her. Při startu výběr
  profilu (návrh P: velká barevná kolečka a +). (výběr při startu nahrazen) (řada na telefonu na výšku nahrazena)
- 2026-11-05 Z hry do menu se dítě vrátí domečkem vlevo nahoře podržením
  1 s, ťuknutí domeček jen zhoupne.
- 2026-11-05 (nahrazeno) Profil zakládá rodič: formulář se otevře podržením „+“ 1 s,
  přezdívka se píše systémovou klávesnicí jen v tomto poli. Výjimka
  z „žádná klávesnice“ v CLAUDE.md. (klávesnice nahrazena)
- 2026-11-05 Výběr profilu (P) se při startu ukáže jen při dvou a více
  profilech, s jedním se jde rovnou do menu.
- 2026-11-05 Počítání je v kategorii „Sčítání a odčítání“, první kategorie
  je „Vše“, název stránky v menu „Matematika“, ve hře název hry.
- 2026-11-05 Systémová klávesnice se nepoužívá vůbec, všechno dotykem.
  Přezdívka profilu se ťuká vlastní mřížkou velkých písmen A–Ž (64 px)
  se smazáním. Na PC jde psát i fyzickou klávesnicí.
- 2026-11-05 Obrázky k menu schválené podle doporučení (#67–#73): hvězdičky
  na telefonu na výšku ve 2 řadách po 5 mezi domečkem a kolečkem, menu na
  šířku s kategoriemi vlevo, paleta 8 barev s kontrastem aspoň 3 : 1,
  výběr profilu na šířku v 1 řadě a na výšku ve 2 sloupcích, mřížka písmen
  ve 2 vrstvách, 2. krok formuláře barva s košem jen při úpravě, plné „CS“
  i na výběru profilu, potvrzení smazání se „Zpět“ na místě ✓.
- 2026-11-05 Telefon na šířku s domečkem podle návrhu C (#68): nahoře pás
  s příkladem, tečkami nápovědy hned vedle a hvězdičkami 2 × 5 u kolečka,
  dole číselník přes celou šířku (do 20 ve 3 řadách po 7, do 10 jako 6 + 5).
  Tečky jdou souvisle po pěti v řadě (druhé číslo pokračuje v řadě prvního).
  Dřívější rozložení s tečkami nahoře daleko od příkladu vlastník zamítl.
- 2026-11-06 Zrychlení testů rozpoznávání psaní zamítnuto: bez zmenšení
  vzorků jde ušetřit jen pár procent. Neopakovat bez nového nápadu.
- 2026-11-06 Návrhy z review kódu (#75–#78) podle doporučení: u dvou panelů
  jen bez ztráty dat (zobrazení víc než 6 profilů samostatně), u přidání na
  plochu bez iPadu na výšku, obnovení stránky jen při nestažené hře
  s odpovídajícím serverem.
- 2026-11-06 Testování se zjednoduší: při práci se pouští jen testy dotčené
  části (sdílená část, menu, hra) a vždy kontroly celku, celé `npm test` jen
  v CI a před PR. Pomalé testy rozpoznávání psaní do vlastní skupiny, testy
  rozložení jako pravidla v cyklu místo snapshotů a testy zdrojového textu
  přepsat na chování. Ochrany se nesnižují, žádný test chování se nesmaže bez
  náhrady. Hooky v `.claude/` mění vlastník sám (nahrazeno). Úkoly #79–#83 před #78.
- 2026-11-06 Ikona aplikace na plochu: varianta A, modré „+ −“ na #F5F5F7 (#78).
- 2026-11-06 Testy sharpCanvas z #77 patří do #81. Všechny nové testy rovnou
  jako pravidla v cyklu (jeden test na pravidlo, popis případu v `expect`),
  ne parametry po jednom oknu.
- 2026-11-07 Testy rozložení menu: posouvaný obsah se smí dotknout lišty,
  druhé posouvané plochy a spodního okraje (0 px, nic se nepřekrývá), jak je
  v dnešním rozložení. Úprava rozložení na 8 px se nedělá (#82, varianta A).
- 2026-11-07 Zrcadlově napsané číslo hra jen přijme, ukázání správného tvaru
  je samostatný úkol (#85, #86).
- 2026-11-07 Tlačítko nápovědy (#84) schváleno, symbol je modrý otazník „?“
  v tlačítku místo barevných teček. Na telefonu na šířku rozložení
  s nápovědou hned od začátku (menší příklad), po ťuknutí se nic neposune.
  (symbol nahrazen)
- 2026-11-07 iPad z plochy (#78): vlastník nechal na Claudovi, zvolena
  varianta A, malá úprava rozložení nastavení a průvodce na iPadu tak, aby
  respektovalo stavový řádek a lištu domů.
- 2026-11-07 Tlačítko nápovědy (#84) nesmí vypadat jako tlačítka čísel: kulaté
  se žárovkou (varianta C). Výjimka z 64 px: v okně iPadu 932 × 500 u číselníku
  do 20 smí mít tlačítko asi 60 px (59,8 px), mezera 8 px od číselníku zůstává.
- 2026-11-07 Hra Omalovánky: prototyp s jednou testovací omalovánkou a sadou
  kreslicích nástrojů, rozdělený na víc úkolů. Barví se jen tahy prstem nebo
  tužkou, žádná automatická výplň. Tah je ořezaný do oblasti, kde začal,
  přetažení mimo ni nic nezabarví.
- 2026-11-07 Kategorie v menu na telefonu na výšku: když se nevejdou (od 3.
  kategorie Kreslení, #88), řada se dočasně posouvá prstem. Vlastník chce
  místo toho rozbalovací výběr kategorií, navrhne se jako samostatný úkol
  s obrázky.
- 2026-11-07 Omalovánky si po návratu pamatují naposledy vybranou barvu
  v paletě, i když se jí ještě nemalovalo (#92).
- 2026-11-07 Noční úkoly Omalovánek schváleny podle doporučení (#96–#104 a
  úpravy #90, #91, #93 kvůli panelu): obrázek přes celou obrazovku, panel
  L-A (pruh vlevo) a na výšku P-A (úchyt dole uprostřed), paleta 12 barev
  varianta A (navíc růžová, tělová, šedá, světle modrá). Pořadí #96, #90,
  #93, #91, #97, #98, #99, #100, #101, #102, #103, #104.
- 2026-11-08 Omalovánky: panel nejdřív ukáže jen nástroje, barvy až po
  ťuknutí na nástroj. Každý nástroj má vlastní sadu barev, i vícebarevné,
  tříštivé a duhové. Navrhne se jako nové úkoly.
- 2026-11-08 Kroužek podržení 1 s je jen ve hře u kolečka nastavení
  a domečku. V hlavním menu tlačítka reagují hned (oprava jako nový úkol).
- 2026-11-08 Ikony nástrojů v Omalovánkách jsou nesrozumitelné a složité.
  Musí být na první pohled jasné, co je to za nástroj (nový úkol s obrázky).
- 2026-11-08 Schváleno podle doporučení: #106 ikony ve stylu B „Stopa
  nástroje“, #105 panel ve dvou krocích. Pořadí #106, #105.
- 2026-11-08 Výběr profilu bez podržení: úprava profilu tužkou, „+“
  a kolečko profilu reagují ťuknutím. Smazání profilu zůstane za podržením
  1 s u „Smazat“ v potvrzení (výjimka z kroužku jen ve hře). Tím je
  nahrazeno „Profil zakládá rodič“ z 2026-11-05.
- 2026-11-08 Panel ve dvou krocích podle obrázků schválen (#105). Ikony
  stylu B (#106) se vlastníkovi nelíbí: převzít osvědčené řešení z jiných
  kreslicích aplikací pro děti, nový návrh ukázat na obrázcích.
- 2026-11-08 Ikony nástrojů ve stylu D „skutečné nástroje šikmo“ (podle
  dětských kreslicích aplikací), vybraná barva na hrotu, fixy se liší
  hrotem (#106).
- 2026-11-08 (tužka nahrazena) Tužka u profilu (#107) vpravo od kolečka. 6 profilů na iPadu
  a telefonu na šířku ve 2 řadách po 3, na menších telefonech se kolečka
  zmenší. Kroužek podržení u „Smazat“ je bílý (#108).
- 2026-11-08 Hranice testů ikon pro styl D (#106): ikony se stejným tělem
  (fixy, štětec a duhový štětec) se liší aspoň o 10 % včetně barvy, ostatní
  o 25 %. Ikona má kromě obrysu nejvýš 3 barvy a 10 částí.
- 2026-11-08 Ikony stylu D se vlastníkovi pořád nelíbí. Ikony nekreslit
  vlastní, převzít hotovou sadu (s licencí, uloženou v repozitáři) a vybrat
  ji podle obrázků (#106).
- 2026-11-08 Každý nástroj v Omalovánkách si pamatuje vlastní naposledy
  zvolenou barvu (nový úkol).
- 2026-11-08 Ikony nástrojů z hotové sady Google Noto Emoji (Apache-2.0),
  vybraná barva jako barevné kolečko v rohu úchytu místo tečky velikosti.
  Puntíkový fix bubliny, proužkový fix sloupek s pruhy, sprej skvrna (#106).
- 2026-11-08 #110 (každý nástroj si pamatuje svou barvu) schválen podle
  doporučení.
- 2026-11-08 Barvu nástroje v kroku nástrojů panelu ukazuje stejné barevné
  kolečko vpravo dole u ikony jako v úchytu (#110).
- 2026-11-08 Vlastník: „Udělej tvoje doporučení“. #95 (rozbalovací výběr
  kategorií na telefonu na výšku) schválen podle doporučení, obrázky D1–D5
  ukázat. Navrhnout úkoly: větší mezera mezi kolečkem profilu a tužkou,
  kolečko barvy nepřekrývá okraj vybraného nástroje a duhu, vlastní sady
  barev nástrojů a vícebarevné barvy.
- 2026-11-08 Přepínač tloušťky čáry (#91) vlastník vůbec nepoznal. Udělat
  ho jinak, aby bylo na první pohled jasné, že jde o tloušťku (nový úkol
  s obrázky).
- 2026-11-08 Omalovánka má být přes celou výšku mezi horní a spodní lištou.
  Na výšku se obrázek otočí o 90°, aby vyplnil výšku (nový úkol s obrázky).
  (otočení nahrazeno)
- 2026-11-09 Výběr kategorií na telefonu na výšku je rozbalovací seznam
  (#95): symboly Vše ▦, Sčítání a odčítání „+ −“, Kreslení ✎, bez ztmavení.
- 2026-11-09 Vlastní sady barev: každý z 8 nástrojů má vlastní sadu
  (varianta B, 44 barev). Nejdřív samostatný úkol na úspornější ukládání
  obrázku, pak sady.
- 2026-11-09 Postup práce zrychlit (#117): Claude smí upravit hooky
  v `.claude/` sám („klidně oprav hooky“). Testy při konci odpovědi se
  nepouští, před commitem jen `test:changed`, dokumentace testy nespouští.
  Celé `npm test` dál v CI a před PR.
- 2026-11-09 Sady barev (#116): podle doporučení výraznější odstíny puntíkového
  fixu a fixu (víc odlišné od štětce) a modřejší stříbrná třpytek. Nové
  obrázky ukázat před implementací.
- 2026-11-09 Odstíny sad v2 schváleny (#116): fix tmavé inkoustové, puntíkový
  6 jasných vlastních barev (výchozí #FF039F), stříbrná #8D9FC3. Celkem 46 barev.
- 2026-11-10 Sprint 3 sloučen do staging a main, sprint 4 založen ze staging.
  Design se bude dělat přes napojení na ElevenLabs. Hotové soubory budou
  uložené v repozitáři a hra nic nestahuje z cizích serverů.
- 2026-11-10 Design přes ElevenLabs začíná obrázky (dlaždice her atd.). Před
  každým generováním Claude vlastníkovi napíše cenu v kreditech. Obrázky ve hře
  mají být malé soubory, aby se rychle stahovaly.
- 2026-11-10 Zákaz postaviček z 2026-11-05 neplatí pro nový design obrázků
  (dlaždice her atd.), postavičky na obrázcích smí být.
- 2026-11-10 Claude smí stahovat vygenerované obrázky z ElevenLabs (do
  dočasné složky, do hry jen vybrané a zmenšené). Návrhy ukazovat rovnou tak,
  jak by vypadaly ve hře. Styl dlaždic minimalistický a čistý, model GPT
  Image 2.5 (první zkouška Recraft byla nepřehledná).
- 2026-11-10 Vlastník: „ok výjimka“. Zákaz `curl`/`wget` zůstává, stahuje se
  jen nástrojem `tools/design/fetch-image.mjs` (HTTPS, jen
  elevenlabsusercontent.com, jen obrázky). Osobní cloudové prostředí
  „Agentic-app“ povoluje jen tento server navíc.
- 2026-11-10 Dlaždice her: vybrána sada 2 (C2 „+ −“, D2 pastelka s delší
  čárou), pozadí obrázků vybělené do bílé dlaždice. Připravit úkol.
- 2026-11-10 Omalovánky: sada obrázků na výběr a ukládání hotových obrázků
  do alba. Nejdřív funkce (s dnešní testovací omalovánkou), obrázky se
  vytvoří společně potom.
- 2026-11-10 #118 obrázky schváleny („ok 118“): třpytky u nejtenčí malují
  stejně jako u malé (jako puntíkový a proužkový fix), nejtenčí vlnka na
  tlačítku má 1,5 px.
- 2026-11-10 Backend zatím ne. Album Omalovánek v IndexedDB jen v zařízení,
  doporučit přidání hry na plochu (Safari maže data webu po 7 dnech bez
  návštěvy). Backend až s předplatným jako samostatné rozhodnutí.
- 2026-11-10 Obrázky výběru omalovánky schváleny („ok 124“): bez prázdných
  míst (jen skutečné omalovánky), na telefonu na výšku náhledy asi 171 px,
  obrázek vyplní celou dlaždici a zaoblené rohy ho ořežou.
- 2026-11-10 Skutečné omalovánky: kočka, pejsek, auto, motýl, rybka (plus
  domek), GPT Image 2.5, každý obrázek jen v 1 variantě, generuje se po 5
  obrázcích (asi 73 kreditů za obrázek).
- 2026-11-10 Sada 5 omalovánek (kočka, pejsek, auto, motýl, rybka) schválena
  tak, jak je. Na telefonu na výšku se omalovánky s postavičkami neotáčí
  (menší obrázek přes šířku). Nahrazuje otočení o 90° z 2026-11-08.
- 2026-11-10 #125 schváleno podle doporučení (vývojová závislost
  `fake-indexeddb` jen pro testy). Úkol B (fotoaparát a kniha) založit
  s upřesněním „cvaku“ podle doporučení.
- 2026-11-10 #126, #127 a #128 schváleny podle doporučení. Na výšku se
  neotáčí žádná omalovánka, ani domek (rozšíření rozhodnutí o postavičkách,
  domek bude na výšku asi o 44 % menší). Obrysy omalovánek jako PNG, limit
  sady 131 072 B. Pořadí: #125, #126, #127, #128.
- 2026-11-10 Obrázky #126 schváleny podle doporučení: ikony 📷 (fotoaparát)
  a 📔 (album), na telefonu na šířku kniha 8 px od náhledů výběru (16 px se
  nevejde), animace cvak, zmenšení a odlet do fotoaparátu.
- 2026-11-10 Obrázky #127 schváleny („Ok 127“): na výšku obrázek rovně přes šířku (390 × 844 → 374 × 280,5 px, 360 × 620 → 344 × 258 px).
- 2026-11-10 Obrázky #128 schváleny („Ok 128“): výběr se 6 omalovánkami a malování kočky, obrysy PNG s 16 úrovněmi průhlednosti podle doporučení.
- 2026-11-10 #129 (velký obrázek z alba a smazání) schválen podle doporučení: koš s kroužkem podržení 1 s je nová výjimka z pravidla o kroužku jen u kolečka a domečku. Malovat dál bude samostatný úkol B ve sprintu 4.
- 2026-11-10 Obrázky #129 schváleny („Ok“): koš 🗑️ na místě fotoaparátu, velký obrázek velký jako v malování (na šířku posun doprava kvůli 16 px od koše), bílý kroužek podržení.
- 2026-11-10 Zrychlení postupu: obrázky před schválením jen u úkolů, které mění vzhled (drobné úpravy ukázat až po implementaci), a víc úkolů (2–3) se navrhuje a schvaluje najednou jedním „ok“, Claude je pak dělá za sebou bez čekání. Testy předem a pomalé testy při commitu zůstávají.
- 2026-11-11 #130, #131 a #132 schváleny podle doporučení (pořadí #130, #131, #132). Druhá sada omalovánek: moře, mořská panna, duha, vánoční baňka, jednorožec (365 kreditů). U #132 kvóta localStorage: teď přijmout, změřit a při překročení poloviny kvóty založit úkol na přesun stránek do IndexedDB ještě v tomto sprintu.
- 2026-11-11 #130: panel nástrojů Omalovánek začíná po každém otevření zavřený, i při úplně prvním otevření v profilu. Nahrazuje automatické otevření panelu při prvním otevření z #96 AC2 a #105 AC1.
- 2026-11-11 Obrázky #131 schváleny („ok“): tlačítko malovat dál se štětcem 🖌️, na šířku 16 px nad košem, na výšku 16 px vlevo od koše.
- 2026-11-11 Obrázky #132 schváleny („ok“): výběr 11 omalovánek v mřížce alba (4 sloupce na šířku, 3 na výšku), moře zjednodušené o 4 malé bublinky (obrys 32 036 B).
- 2026-11-11 Nová mapa postupu v Počítání: #133 (3 kroky, 5 map se střídají), #134 (obrázky z ElevenLabs, asi 730 kreditů, nejdřív zkouška 1 mapy za 146), #135 (animace cesty a cíle), #136 (pohyby prostředí) schváleny podle doporučení, pořadí po #132.
- 2026-11-12 Obrázky #135 schváleny („ok“): zlatá stopa za značkou, rozsvícení zastávky září kolem značky s jiskřičkami, cíl zvětšený 1,3× se zlatou září a konfetami; cíl se na mapě posune doleva, aby se zvětšený vešel celý.
- 2026-11-12 #137 a #138 schváleny („ok 137 138“). Nahrávky jazyků vytváří Claude automaticky přes napojení ElevenLabs (MCP) místo skriptu u vlastníka; nahrazuje „vytvoří najednou skript … který vlastník spustí u sebe“ z 2026-11-04. Podmínka: každý jazyk má pořád stejný hlas (hlas jazyka je pevně v `tools/voice/voice.config.json` a nemění se). Stažení nahrávky do repa jen úzkou výjimkou jako u obrázků (HTTPS, jen elevenlabsusercontent.com, jen mp3).
- 2026-11-12 V nabídce jazyků v menu bude u každého jazyka vlajka (součást #138). Vlajky jako SVG ze sady Noto Emoji uložené v repozitáři (systémové emoji vlajek se na Windows nezobrazí).
- 2026-11-12 Obrázky #138 schváleny („ok“): nabídka jazyků s vlajkami vlevo od názvu, anglické menu a průvodce. Anglický hlas Alice (základní hlas ElevenLabs `Xb7hH8MSUJpSbSDYk0k2`, doporučení, vlastník nevybral jiný).
- 2026-11-12 Tlačítko jazyka (kolečko v liště menu i na výběru profilu) ukazuje kód jazyka podle ISO 639-1 (CS, EN, …) a pod ním vlaječku jazyka; platí pro všechny jazyky (součást #138).
- 2026-11-12 Vlastník: „dělej ty issues rovnou bez mého schvalování“. Claude issues navrhuje, zakládá rovnou se štítkem „schváleno“ a dělá je bez čekání na „ok“; vzhled ukazuje až po implementaci. Ptá se jen u otázek, které musí rozhodnout vlastník, a u generování nad 1 000 kreditů na úkol. Nahrazuje schvalování „ok“ z 2026-11-02 a obrázky před schválením z 2026-11-10.
- 2026-11-13 Výběr omalovánek má být vždy čistý (jen obrysy, bez rozmalované stránky). Rozmalovaný obrázek patří do alba, i bez ťuknutí na fotoaparát (nový úkol).
- 2026-11-13 Koště 🧹 v malování Omalovánek s podržením 1 s a bílým kroužkem je další výjimka z pravidla o kroužku jen u kolečka a domečku (#142).
- 2026-11-13 Klíč (#139 u cíle mapy, #140 ukazatel v Omalovánkách) se mění na návrh B z ElevenLabs: zlatý klíč se dvěma půlkami spojenými dílkem skládačky (hlava s hvězdou, dřík se zuby); dnešní Noto 🔑 se vlastníkovi nelíbil.
- 2026-11-13 Cesta na mapě postupu: vlastník vybral variantu D – stopy podle tématu (zlaté prošlé, bílé poloprůhledné neprošlé, #144) a k tomu podložky zastávek podle tématu a zakřivená cesta (dva navazující úkoly). Pořadí: zakřivená cesta, #144 na ní, podložky.
- 2026-11-19 Mapa v okně (#145): vybrána varianta V2 (vlastník „varianta B“ = druhá): karta asi 75 % plochy, bílý okraj 6 px a stín, ztmavení 40 %. Další úkoly: větší album, další sada omalovánek, kreslení na prázdný papír, srozumitelnější ikony v Omalovánkách (ukládání, mazání atd.) a review UX/UI s návrhy.
- 2026-11-19 Omalovánky: místo nedávných barev v panelu rychlé přepínání: naposledy vybraný nástroj s jeho barvou a guma, aby šlo snadno přepínat (nový úkol).
- 2026-11-19 #143: vlastník přijal pokles AC4 celkem o 5 číslic (3 307 místo 3 312 na UCI) výměnou za otevřenou devítku (94 % místo 60 %, ukázka vlastníka jako 9).
- 2026-11-19 Srozumitelná tlačítka Omalovánek (fotoaparát, album, malovat dál, koš, koště): vlastní ikony z ElevenLabs (varianta B, asi 540–690 kreditů).
- 2026-11-19 Úkoly z review UX/UI schváleny („ok založ je a pokračuj“): #154–#162. Zástupná kolečka „…“ v menu se schovají, místo v liště zůstane (#157). Úprava profilu jednou tužkou v liště místo tužky u každého kolečka (#160). Klíč se spotřebuje až druhým ťuknutím (#159).
- 2026-11-19 #145 mapa v kartě: karta je otevřená 7 s u kroku i cíle (nahrazuje 3 s a 5 s z #133 a #135) a ťuknutím se zavře po doběhu animace (nahrazuje mapu bez ťukací plochy z #134 AC3 a #135). V malých oknech smí být karta větší než 75 %, aby značka měla 64 px.
- 2026-11-19 #154: značka na mapě dojde nejvýš 1,5 s po doletu hvězdiček (nejvýš 2,1 s od ukázání okna, posouvá #135 AC1), klíč a zavření ťuknutím nejpozději 5,6 s od okna (posouvá 5 s z #145 a #139). Konfety padají přes okno s mapou.
- 2026-11-19 #144 stopy na mapě: pod stopami zůstává velmi jemná čára cesty (krytí 20 %), bez ní se cesta přes místa nedala přečíst (UX kontrola). Neprošlé stopy bílé poloprůhledné s tmavým obrysem, ve vesmíru hvězdička v tmavém kroužku. Čeká na názor vlastníka.
- 2026-11-19 #152: limit součtu obrysů omalovánek zvýšen na 434 176 B (270 336 + 5 × 32 768) pro 15 obrysů, limit souboru 32 768 B beze změny. Generování sady 3 stálo 365 kreditů.
- 2026-11-19 #157: tlačítko jazyka v liště menu je úplně vpravo, vyhrazené místo po „…“ je mezi profilem a jazykem (na telefonu na výšku jinak vypadala lišta rozbitě, UX kontrola).
- 2026-11-19 #158: náhledy alba zůstávají přesně na místě z #149, karta stránky se přizpůsobí (okraj 8 px, kde se vejde, jinak nejméně 4 px; od domečku a šipek aspoň 4 px). Ťuknutí na prázdné okénko ho zhoupne s tónem domečku.
- 2026-11-19 #159: klíč čeká v zámku 5 s od doletu, listování výběru ho vrátí do ukazatele, při nenačteném obrysu klíč nevyletí. Klíč v ukazateli je při letu ztlumený, v zámku poskakuje a pootáčí se. Nahrazuje spotřebu klíče jedním ťuknutím z #140 AC5.
- 2026-11-20 Rychlé přepínání v Omalovánkách (#148) bylo matoucí: první tlačítko je vždy nástroj, kterým se maluje (s gumou ten před ní), a přepíná se jen mezi ním a gumou (#163).
- 2026-11-20 Hra bude mít jednu hlavní animovanou postavičku, která děti provází: panda červená, poměrně realistická. Vzhled 3D jako předem vyrenderované animace (ne skutečné 3D ve hře). Nahrazuje zákaz postaviček z 2026-11-05.
- 2026-11-20 Vybrána panda červená varianta 4 z návrhů (ElevenLabs generace `1c0GWhsdj9afuDSs5fed`, GPT Image 2.5, 252 kreditů za 4 návrhy). Je to základ všech dalších póz a pohybů.
- 2026-11-21 První verzi pandy vlastník nechal na Claudovi: pózy z ElevenLabs (obrázky, ne videa, video stojí 1 450–14 000 kreditů za pohyb) rozhýbané ve hře, nejdřív v Počítání (radost, povzbuzení po chybě, oslava) a pozdrav v menu, zatím bez hlasu.
- 2026-11-21 Panda jako videa v nejlepší kvalitě (vlastník „videa z ElevenLabs ať je to co nejlepší kvalita“), nejdřív zkouška pozdravu Kling 3 Pro 1080p 3 s za 2 036 kreditů, zbytek po zkoušce. Nahrazuje pózy místo videí z 2026-11-21. Vlastník: „Ano, výjimka pro mp4“ – videa se stahují jen nástrojem `tools/design/fetch-video.mjs` (HTTPS, jen elevenlabsusercontent.com, jen mp4).
- 2026-11-21 Zkouška pozdravu schválena, vlastník: „Ano, všech 5“ – zbylé pohyby pandy (klid, radost, povzbuzení, přemýšlí, oslava) jako videa Kling 3 Pro, asi 11 100 kreditů. Ve hře snímky po odstranění pozadí, asi 530 kB na pohyb, načítané postupně.
- 2026-11-21 Videa pandy hotová (6 pohybů, celkem 13 279 kreditů včetně zkoušky a odstranění pozadí). První verze pandy jen tam, kde se vejde aspoň 96 px bez zmenšení čehokoli (iPad), na telefonech zatím ne; rozložení telefonu s pandou bude další úkol s obrázky.
- 2026-11-21 Panda se mění (vlastník): useknuté uši vadí, videa se předělají (schváleno asi 13 650 kreditů). Panda se neukazuje stále u příkladu ani v menu, ale jen krátce ve velkém okně: pozdrav při otevření hry nebo menu a oslava po 10 hvězdičkách. Panda mluví podle zvoleného jazyka (zatím čeština a angličtina) veselým dětským/zvířátkovým hlasem, hlasy na výběr ukázat. Nahrazuje umístění z #167 a #168.
- 2026-11-21 Hlas a jméno pandy nechal vlastník na Claudovi: hlas Peanut (ElevenLabs `rBkiq5ZQ43ogwd6i4uIQ`, model eleven_v3, stejný pro češtinu i angličtinu, už se nemění), jméno Rudy (v obou jazycích stejné). Panda se ukazuje ve 4 pohybech (klid, pozdrav, oslava, mluví) z nového výchozího obrázku `gbJQu790nIS0Mdau7nlD`.
- 2026-11-21 Rudy v okně (#169–#171, podle doporučení, vlastník nechal na Claudovi): karta jako mapa (75 % menší strany, panda aspoň 200 px), ťuknutí zavře až po 1 s. Oslava: 10. hvězdička → okno s Rudym → teprve pak karta mapy (posouvá „hned po 10. hvězdičce“ z #145/#154). Pozdrav v menu při prvním ukázání menu na stránce a po návratu ze hry nejvýš jednou za 10 minut; první pozdrav v menu bez dotyku bude v Safari bez hlasu (zvuk ještě není odemčený).
- 2026-11-21 Vlastník: „Udělej všechny body“ z návrhu: Rudy zopakuje pozdrav v menu po prvním ťuknutí, Rudy v Omalovánkách, víc replik Rudyho, oprava „Texture key already in use“ u vlajek, výraznější kolečko barvy podle tloušťky, nová hra a rodičovský přehled. Jemná čára pod stopami (#144) zůstává (podle doporučení). Nová hra: Porovnávání čísel (víc, míň, stejně), podle doporučení. Přehled pro rodiče jen v zařízení za kolečkem nastavení.
- 2026-11-21 Součtový limit všech replik Rudyho (všechny části a jazyky) je od #175 350 KB (dřív 300 KB, s Omalovánkami asi 319 KB). (nahrazeno)
- 2026-11-21 #176: součtový limit replik Rudyho zvýšen z 350 KB na 550 KB (s 8 novými variantami asi 517 KB). (nahrazeno)
- 2026-11-21 #178 (vlastník nechal na Claudovi): Porovnávání na výšku má vysoké karty vedle sebe, tečky po pěti ve sloupcích (asi 55 px) a „=“ pod kartami; karty nad sebou s otočeným znakem vypadaly jako „V“. Nahrazuje AC7 „karty nad sebou“. Menu na nízkém telefonu na šířku, kam se nevejde jedna kategorie, ukazuje rozbalovací výběr z #95 v liště místo sloupce; víc kategorií se ve sloupci dál posouvá (#69).
- 2026-11-22 #181: součtový limit replik Rudyho zvýšen z 550 KB na 750 KB kvůli 8 replikám Porovnávání (2 varianty pozdravu a oslavy v cs a en, asi 270 kreditů).
- 2026-11-22 Rudy v dialogovém okně vlastníkovi vadí. Rudy se ukáže přímo na obrazovce (bez karty a ztmavení) a jen po dokončení 10 hvězdiček. Pozdravy v menu a ve hrách a pochvala v Omalovánkách se ruší. Nahrazuje okno z #169–#171 a chvíle z #173, #175, #181.
- 2026-11-22 Porovnávání se předělá: příklad „4 ☐ 2 = 2“, dítě do okénka doplní + nebo − psaním prstem (jako psaní v Počítání) nebo ťuknutím podle nastavení; v nastavení rozsah do 10 nebo do 20. Nahrazuje úplně hru s tečkami (#178–#182: karty s tečkami, nápověda párováním, otázka víc/míň a hlas průvodce).
- 2026-11-22 Porovnávání < > = patří do stejné hry jako + − (podle doporučení): hra se přejmenuje na „Znaménka“, v nastavení řada „Znaménka“ (+ − / < > = / vše, výchozí + −); u < > = příklad „4 ☐ 2“. Psaní prstem rozpozná i <, > a =. Dlaždice „☐ + −“ zůstává.
- 2026-11-22 Přehled pro rodiče (#183, #184) patří do hlavního menu, ne do nastavení hry. Claude zvolil: tlačítko na vyhrazeném místě v liště menu, otevře se podržením 1 s (rodičovská brána jako kolečko), přehled za aktivní profil po hrách (Počítání i Znaménka); z nastavení Počítání tlačítko Přehled zmizí.
- 2026-11-22 Odměny (mapa postupu a klíče) jsou stejné v každé hře a přenositelné mezi hrami: jeden postup na mapě za profil, krok z kterékoli hry s hvězdičkami (Počítání, Znaménka) se počítá do stejné mapy, klíče společné (#193).
- 2026-11-22 Režim úpravy profilu (po ťuknutí na tužku v liště, #160): u každého profilu tužka vpravo nahoře nad kolečkem a změněné barvy, aby šlo poznat režim úpravy (#197).
- 2026-11-24 Kategorie her v menu zatím jen dvě: „Matematika“ (Počítání, Znaménka) a „Tvoření“ (Omalovánky); „Vše“ zůstává jako první volba (#199).
- 2026-11-29 Nová hra Autobus (Matematika): autobus přijíždí na zastávky, někdo vystoupí nebo nastoupí a dítě spočítá, kolik lidí jede dál. Cestující jsou vždy vidět. Obrázky (autobus, cestující, zastávka, dlaždice) rovnou z ElevenLabs, schváleno asi 1 500–2 000 kreditů. Vlastník: „zkus to udělat co nejlépe a pak budeme ladit“.
- 2026-11-29 Omalovánky s nedotaženými čarami (kočka, pejsek, jednorožec, dinosaurus): obrázky zůstanou stejné, malování se změní tak, aby barva nepřetekla přes čáru (obarví se jen to, kam se z místa tahu dá dojít bez překročení čáry) (#204).
- 2026-11-29 Autobus bez příkladu: dítě jen určí, kolik lidí jede dál. Nástup ukazuje zelené „+1“ a stoupající tón, výstup „−1“ a klesající tón, aby dítě vidělo, že nastoupení je plus a vystoupení mínus (#205).
- 2026-11-29 Autobus: místo „−1“/„+1“ po jednom jedno trvalé číslo za zastávku („−3“, „+2“, u smíšené obě), vidět až do odjezdu; nástup a výstup asi dvakrát pomaleji (#209, nahrazuje #205 AC2–AC4).
- 2026-11-29 Autobus: zastávka podle #209 je moc pomalá, časy asi 1,4× první verze (5 + 5 asi 14 s). Nad autobusem je vidět počet lidí při příjezdu, během zastávky se nemění, po správné odpovědi se přepíše na nový (#210, nahrazuje 2× z #209).
- 2026-11-30 Autobus do 20 s číselníkem na nejmenších telefonech (744×296, 800×300, 844×340, 360×620): výjimka z 64 px, tlačítka číselníku asi 50–57 px, aby okna autobusu měla aspoň 34 px (#206, podobně jako 48 px u teček z #54).
- 2026-12-08 Odemykání omalovánek klíčem se ruší, i po opravě #211 na iPadu nefungovalo. Všechny omalovánky jsou otevřené od začátku a klíče se ruší ve všech hrách, mapa postupu zůstává bez klíče u cíle (#212, nahrazuje #140, #159, #193 klíče, #195, #211).
- 2026-12-08 Nové hry: Ježek pro 3–4leté (#213) a Písmenka (#214), vlastník nechal návrh na Claude a schválil kredity ElevenLabs na obrázky a hlas (Ježek strop 2 500, Písmenka asi 1 050).
- 2026-12-08 Ježek (#213): na nejmenších telefonech (360×620, 375×667, 390×664, 744×296, 800×300, 844×340) smí být jablka menší, aspoň 80 px, jinde 120 px (vlastník „Menší jablka“).
- 2026-12-08 Písmenka (#214, rozhodl Claude): anglický název „Letter Hunt“ („Find the Letter“ se nevešel na dlaždici), kategorie „Písmena“ se symbolem „A B“, úvodní věta jen při otevření hry, po správném písmenu hlas mlčí. Od 6 her smí být dlaždice menu nejvýš o 15 % menší, aby blok dlaždic nepřesáhl jazyk (#67, #156).
- 2026-12-09 Hlas ježka (#213) se vlastníkovi zdál umělý a rychlý. Vybral ukázku A: stejný hlas Katty (anglicky Alice), ale model eleven_v3 s pomalejším a jemnějším přednesem. Jen pro Ježka, hlasy jazyků jinde se nemění (asi 640 kreditů včetně ukázek).
- 2026-12-09 #218: limit součtu obrysů omalovánek zvýšen na 532 480 B (434 176 + 3 × 32 768) pro 18 obrysů. Vygenerované vánoční obrázky měly 54–72 oblastí, drobné ozdoby se vyplnily čarou místo nového generování. Generování stálo 570 kreditů (190 za obrázek, ne 73).
- 2026-12-09 #219 (rozhodl Claude podle přání vlastníka „zlatá a stříbrná“): krok barev Omalovánek má 15 ploch (vybraný nástroj a 14 barev), krok nástrojů dál nejvýš 14 (#105, #118). Pravidla sad z #116 AC2 platí pro místa 1–12. Třpytky mají jen 3 vlastní barvy a stříbrná se od šedé liší o ΔE asi 19 místo 21, protože zlatá a stříbrná jsou teď u všech nástrojů.
- 2026-12-11 Křížovka (#220, rozhodl Claude podle přání vlastníka „udělej jednu testovací“): kategorie Písmena, písmena se ťukají z nabídky (ne psaní prstem), každý jazyk má vlastní křížovku (cs tajenka DORT, en CAKE), diktát říká název písmene (i „ypsilon“), políčka křížovky nejsou ťukací a smí mít aspoň 44 px. Obrázky a hlas stály 915 kreditů.
- 2026-12-11 Křížovka: písmena se píší prstem, ne vybírají z nabídky (vlastník „Chci aby šel do těch políček psát“, #222). Píše se kamkoli na křížovku do zvýrazněného políčka, rozpoznávání velkých písmen ze sady UJI Pen Characters (CC BY 4.0) jen v zařízení, přijme první nebo o nejvýš 20 % horší druhé nejpodobnější písmeno, po 2 nepřijatých zápisech obrys, po 4 projde cokoli. Hlas po chybě říká jen potřebné písmeno (nahrazuje #220 AC4). Na telefonu na výšku stačí políčka velká jako v #220.
- 2026-12-11 Hlas Křížovky byl rychlý, sekaný a nesrozumitelný (vlastník). Nové nahrávky stejnými hlasy jazyků modelem eleven_v3 jako u Ježka, písmena celou větou („Písmeno er.“, „The letter kay.“), stříhá se jen v tichu (#223, 576 kreditů).
- 2026-12-11 #224 (rozhodl Claude podle přání vlastníka „počítej s dětským psaním“): rozpoznávání písmen ověřeno na uměle pokřivených zápisech (náklon, roztřesení, roztažení, přetažené a nedotažené čáry), přijetí druhého písmene do 30 % místo 20 %, práh čmáranice 0,325 místo 0,34. Skutečné dětské písmo nezměřeno.
- 2026-12-11 Další křížovky schváleny („Jo“, asi 1 500 kreditů): česky SLON (OSEL, LAMPA, OKNO, NOS), MRAK (MRKEV, ROBOT, LAMA, KOZA), LIST (LEV, PIANO, SOVA, TYGR), anglicky FISH (FROG, PIG, SUN, HEN), BEAR (BALL, BED, APPLE, CAR), MOON (MOUSE, DOG, FOX, NEST). Po vyluštění přijde další křížovka, profil si pamatuje, kde skončil.
- 2026-12-11 #225: součtový limit nahrávek jazyka (z #50) zvýšen z 1 MB na 1,5 MB kvůli 4 křížovkám na jazyk (cs asi 1,25 MB, en 1,26 MB); Křížovka stahuje nahrávky jen křížovky na řadě. Mrak tajenky tónovaný do modra (bílý na bílé kartě nebyl vidět).
- 2026-12-11 #226: hlas Křížovky říká jen název písmene bez „písmeno“ (vlastník), anglická písmena nahraná po jednom, 951 kreditů.
- 2026-12-11 #227: Křížovka si pamatuje rozdělanou křížovku (vlastník), nahrazuje #225 AC4 „od začátku“.
- 2026-12-11 #228: výběr křížovky v nastavení Křížovky (vlastník), karty s obrázkem a tajenkou, bez nadpisu; na telefonu na šířku hvězdičky pod kolečkem.
