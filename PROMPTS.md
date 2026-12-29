# Použité prompty (AI)

Nástroj: **Claude Code (Anthropic)**, spúšťaný v termináli nad priečinkom projektu.
Prompty sme zadávali spoločne ako tím. Nižšie sú zhrnuté po fázach v poradí, v akom projekt
vznikal. Výsledok každej fázy sme prešli a odskúšali v prehliadači; čo sa nám nepáčilo alebo
nefungovalo, sme opravili ďalšími krátkymi promptmi (uvedené pod každou fázou).

## 1. Analýza zadania a plán

> Prečítaj si zadanie záverečného projektu (PDF) a navrhni plán hry Zápalkové hlavolamy, ktorý
> pokryje všetky požiadavky zadania aj bodovanie (responzivita a drag and drop, JSON, PWA, video,
> prerušenie a opakovanie úloh, nápoveda a riešenie, návod a tlač, senzory, favicon).
>
> Technické požiadavky: čistý HTML, CSS a JavaScript (ES moduly), žiadne frameworky, knižnice ani
> build krok, aby sa dal priečinok rovno nahrať na školský server. Grafika hry vektorovo (SVG),
> aby sa škálovala na mobile, tablete aj desktope. Hra má byť po slovensky aj po anglicky
> s prepínačom jazyka. Názov hry je STRIKE.
>
> Vzhľad: 2000s futurizmus v duchu hry Mirror's Edge, teda veľa bielej plochy, jedna výrazná
> akcentová farba, ostré hrany, minimalistické, ale premyslené detaily. Rozloženie ako Duolingo:
> kategórie ako „jednotky“ s cestičkou úrovní, výrazné tlačidlá, panel s výsledkom po vyriešení,
> XP a úrovne. Navrhni konkrétnu paletu, písma a rozloženie obrazoviek.
>
> Ďalej navrhni štruktúru súborov, formát JSON pre úlohy (kategória, zadanie, riešenia,
> nápoveda) a logiku náhodného poradia, ktorá vydrží zatvorenie prehliadača a neopakuje úlohy,
> kým sa neodohrajú všetky v kategórii. Navrhni aj, ako si rozdelíme prácu vo dvojici.

Doplnenie k plánu:

> Preklady urob ako dva slovníky kľúč – text (`js/i18n/sk.js`, `js/i18n/en.js`) s prepínačom
> SK/EN v hornej lište; texty úloh nech sú priamo v JSON ako `{sk, en}`, aby sa nová úloha
> pridávala iba do jedného súboru. Git a nasadenie zatiaľ nerieš, najprv nech hra funguje.

Schválený dizajn (návrh AI, ktorý sme si vybrali a ponechali):

- **Paleta:** biele pozadie `#ffffff` a jemné sivé roviny `#f4f4f2`, text `#111214`. Značková
  červená `#e4262c` (hlavička zápalky, hlavné tlačidlá, kategória rovníc), modrá `#1f6bff`
  (rímske číslice, úroveň) a žltá `#ffc21a` (logické úlohy), zelená `#12a150` iba pre úspech.
- **Písma:** Archivo (variabilné, široký rez pre nadpisy) a JetBrains Mono pre čísla, štítky
  a počítadlá; obe uložené lokálne ako woff2 s licenciou OFL.
- **Tvarové prvky:** ostré rohy (radius 2 px), štítky v tvare kosodĺžnika, karty s odrezaným
  rohom, „hrubé“ tlačidlá so spodným tieňom, ktoré sa pri stlačení zatlačia (ako v Duolingu),
  hracia plocha s jemnou mriežkou ako technický výkres, krátke a rýchle animácie (120 – 420 ms),
  vypnuté pri `prefers-reduced-motion`.
- **Zápalka:** tmavé drievko s odleskom a zaoblená červená hlavička s bielym odleskom.
- **Domov:** úvod s rovnicou zo zápaliek a tlačidlom Začať hrať (alebo Pokračovať), pod ním tri kategórie ako
  jednotky s číslom, popisom, kolom a cestičkou okrúhlych uzlov v cik-cak (hotové s hviezdičkami,
  aktuálny pulzuje s bublinou Štart, ďalšie zamknuté). Na širokej obrazovke bočný panel s denným
  cieľom, úrovňou, krátkym návodom a inštaláciou aplikácie.
- **Hra:** hore krížik a pruh postupu v kole, potom štítok kategórie, zadanie veľkým písmom
  a počítadlo ťahov, v strede hracia plocha s odkladacou plochou, dole pevný panel nástrojov
  Nápoveda · Reset · Riešenie · Nahrávať. Po vyriešení sa zdola vysunie panel s výsledkom.
- **Responzivita:** jeden stĺpec na mobile, od 64 rem bočný panel, plocha sa škáluje cez
  `viewBox`.

## 2. Kostra projektu

> Podľa schváleného plánu vytvor kostru projektu. Štruktúra priečinkov:
>
> - `index.html` – aplikácia (domov a hra v jednej stránke, smerovanie cez `#/` a
>   `#/play/<kategória>`), SVG sprite s ikonami
> - `navod.html` – samostatná stránka s návodom, ktorá sa dá vytlačiť
> - `css/tokens.css` (farby, písma, rozmery, pohyb ako CSS premenné), `css/app.css` (hra),
>   `css/help.css` (návod), `css/print.css` (tlač)
> - `js/main.js` (štart, smerovanie), `js/i18n.js` a `js/i18n/sk.js`, `js/i18n/en.js`
>   (preklady), `js/store.js` (ukladanie do `localStorage`), `js/ui/` (obrazovky a komponenty)
> - `data/puzzles.json` – jediný zdroj úloh
> - `fonts/`, `icons/`, `favicon.svg`, `manifest.webmanifest`, `sw.js`
> - `tools/` – pomocné skripty pre vývoj, ktoré hra nepotrebuje
>
> Nepoužívaj externé knižnice ani CDN, všetko má byť v priečinku, aby hra fungovala aj offline.
> Fonty Archivo a JetBrains Mono stiahni ako woff2 (latin a latin-ext kvôli diakritike) a pridaj
> ich licencie OFL. V `tokens.css` priprav schválenú paletu a písma, zvyšok CSS nech používa iba
> premenné. Prekladový modul nech vie dosadzovať premenné (`{n}`) a slovenské množné číslo
> (1 zápalka, 2 zápalky, 5 zápaliek) a prekladať statické prvky cez atribúty `data-i18n`.
> V `store.js` priprav uložený stav: jazyk, XP, denný cieľ a postup v každej kategórii.

## 3. Model úlohy a hracia plocha

> Navrhni model, v ktorom má každá úloha pevný zoznam miest (slotov), kam sa dá položiť zápalka.
> Výraz ako `"6+4=4"` sa má preložiť na sloty: číslice ako sedemsegmentovka, znamienka plus,
> mínus, krát, rovná sa, menší a väčší a rímske číslice I, V, X. Plus musí vzniknúť z dvoch
> zápaliek uložených krížom cez seba. Pre logické úlohy priprav štvorcovú a trojuholníkovú
> mriežku. Plochu vykresli ako responzívne SVG, zápalka musí mať zaoblenú hlavičku.

## 4. Drag and drop a otáčanie

> Sprav presúvanie zápaliek cez Pointer Events, aby to fungovalo rovnako myšou aj prstom.
> Zápalka sa prichytí iba do slotu s rovnakým sklonom, počas ťahania ukáž obrys cieľového miesta.
> Otáčanie: dvojklik alebo dvojité ťuknutie, koliesko myši, klávesa R a druhý prst počas ťahania.
> Pridaj odkladaciu plochu pre odobraté zápalky a počítanie ťahov.

Opravy:

> Pri „=“ a „×“ sa niekedy chytí iná zápalka, než na ktorú klikám, lebo ležia tesne pri sebe.
> Vyber vždy tú, ktorej drievko je najbližšie ku kurzoru alebo prstu.

> Keď počas ťahania otočím zápalku kolieskom, hneď skočí do niektorého slotu. Počas ťahania ju
> len otoč, kam zapadne, nech sa rozhodne až po pustení.

## 5. Úlohy v JSON

> Vytvor `data/puzzles.json` s aspoň 5 úlohami v každej z troch kategórií (rovnice a nerovnice,
> rímske číslice, logické úlohy), vrátane príkladov zo zadania (3×3=5, X=VIII−II, trojuholník).
> Každá úloha má kategóriu, zadanie, všetky riešenia a nápovedu v SK aj EN; aspoň jedna má viac
> riešení. Napíš aj skript `tools/verify.mjs`, ktorý prejde všetky možné ťahy a overí, že zoznam
> riešení v JSON je správny a úplný.

Opravy:

> Úloha X=VIII−II zo zadania sa nedá vyriešiť jedným ťahom, lebo zmena „=“ na „−“ stojí dve
> zápalky. Nech jedna čiara z „=“ platí ako mínus a mínus s ďalšou čiarou nad alebo pod ním
> ako „=“, tak ako by to čítal človek na papieri.

> Keď v rímskom čísle po presune ostane medzera (napr. „VI I“), hra riešenie neuzná. Medzery
> medzi rímskymi znakmi ignoruj, „VI I“ je VII.

> Plus, ktorého vodorovná zápalka leží v slote čiary „=“ (trochu mimo stredu), stále vyzerá ako
> plus. Nech ho hra tak aj počíta.

## 6. Obrazovky hry

> Sprav domovskú obrazovku s kategóriami ako cestičkou uzlov (výber kategórie, postup v kole)
> a obrazovku hry so zadaním, počítadlom ťahov a tlačidlami Nápoveda, Reset, Riešenie a Nahrávať.
> Po vyriešení zobraz spodný panel s výsledkom. Rozohraná úloha sa musí po zatvorení prehliadača
> obnoviť a dohrané úlohy sa nesmú opakovať, kým sa neodohrajú všetky v kategórii.

## 7. Riešenie, senzory a videozáznam

> Riešenie zobraz animáciou presunu zápaliek. Na mobile: naklonenie doľava ukáže riešenie, dve
> krátke zatrasenia resetujú úlohu (DeviceOrientation, DeviceMotion, povolenie na iOS).
> Videozáznam riešenia urob cez canvas a MediaRecorder s prehratím a stiahnutím videa.

Opravy:

> Video nahraté v Chrome nemá dĺžku, prehrávač ukazuje nekonečno a nedá sa v ňom posúvať.
> Oprav to tak, aby sa dalo pretočiť.

> Na mobile sa po povolení senzorov tlačidlo Zapnúť ukazuje pri každej ďalšej úlohe znova.
> Po povolení nech senzory ostanú zapnuté.

## 8. PWA

> Doplň `manifest.webmanifest`, service worker s uložením všetkých súborov do cache (hra musí
> fungovať offline), favicon a ikony aplikácie a tlačidlo na inštaláciu.

## 9. Návod a tlač

> Vytvor stránku `navod.html` s popisom hry, kategóriami, ovládaním pre desktop aj mobil (pokyny
> platné iba pre mobil zvlášť), ukážkovým riešením a pravidlami zo zadania. Pri tlači nech sa
> nezobrazuje menu, tlačidlá ani hracia plocha.

Opravy:

> Obrázky znamienok (mínus, plus, krát) v návode sú pridrobné, zväčši ich.

> V ukážkovom riešení 6+4=4 je tretí krok zle: pri zmene 6 na 0 sa prostredná zápalka presúva
> hore doprava. Oprav text v oboch jazykoch aj zvýraznenú zápalku na obrázku.

## 10. Testovanie

> Otestuj hru v Chrome a Firefoxe cez Playwright: vyrieš každú úlohu skutočným ťahaním myšou,
> over video, offline režim, tlač návodu a senzory v mobilnej emulácii. Nájdené chyby oprav
> a stránky skontroluj W3C validátorom (HTML aj CSS).

## 11. Úpravy po hraní

> Odstráň sériu dní (streak) úplne. Dohrané úlohy nech sa dajú zahrať znova (bez XP, ale
> s možnosťou zlepšiť hviezdičky). Počas ťahania zápalky nech ju klávesa R otočí. Indikátor
> nahrávania s časom zobrazuj iba počas nahrávania.

Opravy:

> Indikátor REC 00:00 je stále vidieť, aj keď nenahrávame. Zisti prečo a oprav to.

> Príčinou bola stará verzia CSS v cache. Service worker nech berie súbory najprv zo siete
> a cache použije iba bez internetu, aby sa zmeny prejavili hneď.

> Text na štítku REPLAY pri opakovanej úlohe sa nedá prečítať, oprav farbu.

## 12. Kontrola kódu

> Sprav dôkladnú kontrolu kódu: over, či sú splnené všetky body zadania, odstráň zbytočne
> zložité alebo nepoužívané časti, doplň komentáre, aby bol kód čitateľný. Doplň README.md
> a presuň projekt do repozitára predmetu.

Opravy:

> Trasenie a náklon nefungujú, ak ich skúsime hneď po otvorení úlohy. Oprav to.

> Validátor hlási chybu pri odkaze na stiahnutie videa (atribút `download` bez `href`). Oprav to.
