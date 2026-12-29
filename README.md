# STRIKE · zápalkové hlavolamy

WEBTE1, záverečné zadanie (ZS 2026/2027). Bohdan Myrinets a Dmytro Hodunov, FEI STU.

Odkaz na školský server: <https://webte1.fei.stuba.sk/~xmyrinets/ZaverecneZadanie/>

STRIKE je hra so zápalkovými hlavolamami vo forme PWA. Zápalky sa presúvajú myšou alebo prstom
(drag and drop), dajú sa otáčať a ukladať krížom cez seba (znamienko plus). Hra má 21 úloh v troch
kategóriách: rovnice a nerovnice, rímske číslice a logické úlohy. Beží výlučne na strane klienta,
bez knižníc a bez build kroku (čisté HTML, CSS a JavaScript ES moduly).

## Spustenie

Hra načítava úlohy z `data/puzzles.json` cez Fetch API a používa ES moduly a service worker, preto
ju treba otvoriť cez HTTP server (na školskom serveri to funguje priamo, lokálne napr.
`python3 -m http.server` v tomto priečinku a potom <http://localhost:8000/>). Senzory mobilu
(náklon, trasenie) fungujú iba cez HTTPS.

Kontrola úloh (iba pri vývoji, vyžaduje Node.js): `node tools/verify.mjs`. Skript prejde všetky
možné ťahy každej úlohy a overí, že zoznam riešení v JSON je správny a úplný.

## Splnenie zadania

| Požiadavka | Riešenie |
| --- | --- |
| (1) Responzivita aj grafiky | Plocha je SVG so `viewBox`, škáluje sa na každý displej; rozloženie cez CSS grid a media queries (mobil, tablet, desktop). |
| (2) Zápalka s hlavičkou, posúvanie, otáčanie, 2 zápalky nad sebou | Zaoblená červená hlavička (elipsa). Pointer Events: jeden kód pre myš, prst aj pero (`js/drag.js`). Otáčanie: dvojklik / dvojité ťuknutie, koliesko, klávesa R (aj počas ťahania), druhý prst, tlačidlo ↻. Plus = dve zápalky krížom cez seba v jednom strede (napr. úloha NUM-03, NUM-01). |
| (3) Viac úloh, výber kategórie | 21 úloh (7 v každej kategórii). Na domovskej obrazovke si hráč vyberie kategóriu (cestička uzlov v štýle Duolinga). |
| (4) Tri kategórie | `numeric` (rovnice/nerovnice), `roman` (rímske číslice), `logic` (štvorce, trojuholníky, pohár, rybka). |
| (5) JSON s riešením a nápovedou | `data/puzzles.json`: kategória, zadanie, všetky riešenia a nápoveda (SK aj EN). Formát je popísaný priamo v súbore (kľúč `format`). 12 úloh má viac riešení. Pridanie úlohy = jeden nový záznam v JSON. |
| (6) Náhodné poradie | Pre každú kategóriu sa ID úloh zamiešajú (Fisher-Yates) do fronty v `localStorage` (`js/store.js`). |
| (7) Prerušenie bez opakovania | Fronta, dohrané úlohy aj rozohraná doska (pozície zápaliek) sa ukladajú do `localStorage`. Po návrate hra pokračuje tou istou úlohou a dohrané sa neukážu, kým sa kolo neskončí. Nové úlohy z JSON sa doplnia do fronty. |
| (8) Ukončenie, nápoveda, riešenie, reset, senzory | Úloha sa skontroluje po každom ťahu a panel oznámi vyriešenie. Tlačidlá Nápoveda, Reset, Riešenie (animácia presunov). Na mobile: naklonenie doľava ukáže riešenie, dve krátke zatrasenia úlohu resetujú (`js/sensors.js`). |
| (9) Videozáznam | Tlačidlo Nahrávať: plocha sa kreslí do `<canvas>` a `MediaRecorder` z neho vyrobí video WebM/MP4 na prehratie a stiahnutie (`js/recorder.js`). Nahrať sa dá aj animácia riešenia. |
| (10) Popis, návod, tlač | `navod.html`: cieľ hry, kategórie, ovládanie (desktop aj mobil, pokyny iba pre mobil), príklad riešenia, pravidlá zo zadania. `css/print.css` pri tlači skryje menu, tlačidlá a hraciu plochu. |
| (11) Favicon, názov | Názov STRIKE, `favicon.svg`, ikony PWA v `icons/`. |
| PWA | `manifest.webmanifest` a `sw.js` (uloží všetky súbory, hra beží offline), tlačidlo Inštalovať. |
| W3C, Chrome, Firefox | HTML aj CSS bez chýb vo W3C validátore (`docs/`). Otestované v Chrome a Firefoxe (vyriešenie všetkých 21 úloh ťahaním, video, mobilná emulácia senzorov). |

## Ovládanie

- **Myš:** ťahaj zápalku, dvojklik alebo koliesko ju otočí, počas ťahania aj klávesa R
  (Shift+R opačne). Prerušovaný obrys ukáže, kam zápalka zapadne (červený = treba otočiť).
- **Prst:** ťahaj zápalku, dvojité ťuknutie ju otočí, počas ťahania aj ťuknutie druhým prstom.
- **Klávesnica:** Tab na zápalku, šípky posun, R otočenie, Enter pustiť, H nápoveda, Backspace reset.
- **Mobil:** naklonenie doľava = riešenie, dve krátke zatrasenia = reset (na iPhone treba najprv
  povoliť senzory tlačidlom Zapnúť).

## Štruktúra

- `index.html`: aplikácia (domov a hra, smerovanie cez `#/` a `#/play/<kategória>`)
- `navod.html`: popis hry a návod, optimalizovaný pre tlač
- `data/puzzles.json`: všetky úlohy (jediný zdroj úloh)
- `css/`: `tokens.css` (farby, písmo), `app.css` (hra), `help.css` (návod), `print.css` (tlač)
- `js/`
  - `glyphs.js`: geometria zápaliek (sedemsegmentové číslice, znamienka, rímske číslice, mriežky)
    a čítanie dosky späť ako text (`"8-4=4"`) s vyhodnotením rovnice
  - `rules.js`: počítanie štvorcov a trojuholníkov pre logické úlohy
  - `puzzles.js`: načítanie JSON a preklad úlohy na sloty, kontrola vyriešenia
  - `board.js`: vykreslenie SVG plochy a animácie
  - `game.js`: jedna rozohraná úloha (prichytávanie, otáčanie, ťahy, reset, riešenie)
  - `drag.js`: drag and drop cez Pointer Events
  - `solution-anim.js`: plán animácie riešenia
  - `recorder.js`: videozáznam, `sensors.js`: senzory mobilu
  - `store.js`: postup v `localStorage`, `i18n.js` a `i18n/sk.js`, `i18n/en.js`: preklady SK/EN
  - `main.js`, `help.js`: štart aplikácie a stránky s návodom, `ui/`: obrazovky a komponenty
- `sw.js`, `manifest.webmanifest`, `favicon.svg`, `icons/`: PWA
- `tools/verify.mjs`: kontrola úloh (nie je súčasťou hry)
- `docs/`: výpisy z HTML a CSS validátora

## Ako funguje model úlohy

Každá úloha má pevný zoznam **slotov**, miest, kam sa dá položiť zápalka (stred a uhol). Výraz ako
`"6+4=4"` sa preloží na sloty buniek: číslica má 7 segmentov, znamienko sloty pre mínus, plus, krát,
rovná sa a nerovnosti, rímska číslica sloty pre I, V a X. Zápalka sa prichytí iba do slotu
s rovnakým sklonom, preto ju niekedy treba otočiť. Pri výrazoch hra prečíta dosku späť ako text
a overí, či rovnica platí; uzná tak každé správne riešenie v limite ťahov. Logické úlohy sa
kontrolujú pravidlom (počet štvorcov alebo trojuholníkov), alebo presnou zhodou s riešením z JSON.
Ťah je zápalka, ktorá opustila svoje pôvodné miesto, takže vrátenie zápalky späť sa nepočíta.

## Knižnice a zdroje

- Bez knižníc a frameworkov.
- **Fonty:** [Archivo](https://fonts.google.com/specimen/Archivo) a
  [JetBrains Mono](https://www.jetbrains.com/lp/mono/), self-hosted vo `fonts/` ako `.woff2`,
  licencia SIL Open Font License 1.1 (`fonts/OFL-Archivo.txt`, `fonts/OFL-JetBrainsMono.txt`).
- Ikony, favicon a grafika zápaliek sú vlastné SVG.
- Klasické zápalkové hlavolamy (napr. 6+4=4, pohár s čerešňou, rybka) sú známe hádanky; ich
  zadania a riešenia sme zapísali sami a overili skriptom `tools/verify.mjs`.

## AI nástroje

Pri tvorbe kódu a textov sme použili nástroj **Claude Code (Anthropic)**. Použité prompty sú
zdokumentované v súbore `PROMPTS.md`. Za výsledný obsah a funkčnosť riešenia zodpovedáme a vieme
ho vysvetliť.
