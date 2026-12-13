# DESIGN.md – jak Kdy na chatu vypadá a mluví

Jediný závazný zdroj pravdy pro vzhled aplikace (spec #445). Řídí se jím člověk i agent, který píše nebo převádí obrazovku, a `/code-review` při posuzování UI diffu. Když se s ním jiný dokument rozchází (skill `CabinSaaS_Architect`, `docs/plans/redesign-faze-4-*`, mockupy v `docs/design/`), platí tento. Mockupy jsou archiv a inspirace, ne pravidla.

Hodnoty tokenů žijí v kódu (`frontend-v2/src/styles/variables.css`, `shadcn-tokens.css`). Tento dokument říká, který token, komponentu a vzor použít. Konkrétní hex hodnoty proto neopisuje. Co ještě neexistuje, je označené **Cíl** s číslem ticketu. Do té doby platí pravidlo, jen kanonická komponenta nebo guard chybí.

## 1. Principy a směr

- **Jedle a teplý papír.** Obsah leží na plných kartách v barvě starého papíru nad titulní fotkou chaty pod teplým závojem (`AppBackdrop`). Žádné bílé ani skleněné karty, žádné studené šedi.
- **Klid.** Málo prvků, jasná hierarchie, mezi kartami vzduch. Appka neupozorňuje sama na sebe.
- **Jeden akcent.** Zelená Jedle (`--brand-primary`) patří hlavní akci, aktivní položce navigace a odkazům. Všechno ostatní je inkoust, tlumená hnědá a papír.
- **Tichý tón.** Varování a stavy nese tónovaná ikona, krátký štítek nebo jemné pozadí z tokenů. Hlasitý banner ani barevný proužek vlevo (#355) se nepoužívá.
- **Mobil první.** Navrhuje se pro 360–430 px (`docs/PRODUCT.md`). Obrazovka musí fungovat od 320 px. Desktop má boční panel `DesktopSidebar` a obsah zarovnaný k němu s mezerou 20 px; rám obsahu má strop 1720 px (1680 px obsahu bez odsazení); volné místo na širším monitoru zůstává vpravo (#763).
- **Jen světlý režim a jedno téma.** Tmavý režim, tenant témata a `next-themes` #458 odstranil. Nový kód je nepřidává: žádný selektor `.dark`, varianty `dark:`, `[data-theme]` ani `prefers-color-scheme` (guard `themeVariant`).
- **Přístupnost od začátku.** Kontrast textu ≥ 4,5 : 1, prvků UI ≥ 3 : 1. Viditelný focus, ovládání z klávesnice, respekt k `prefers-reduced-motion`. Barva člena nikdy nestojí sama, vždy s iniciálou nebo avatarem a jménem.
- **Nová barva nebo písmo je rozhodnutí uživatele.** Agent udělá picker v `docs/design/` (vzor `10-zelena-atomy.html`) a nechá vybrat.

## 2. Tokeny

### Vrstvy

| Vrstva | Proměnné | Kdo je smí použít |
|---|---|---|
| Surová paleta | `--raw-*` | jen definice tokenů ve `variables.css` |
| Sémantické tokeny | `--text-*`, `--bg-*`, `--brand-*`, `--status-*`, `--border-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--font-*`, `--transition-*`, `--z-*`, `--touch-target-*` | všechny komponenty |
| Povrchy redesignu | `--page`, `--sheet`, `--sheet-alt`, `--inset`, `--rule`, `--rule-soft`, `--glow`, `--lift`, `--ok`/`--low`/`--empty` a jejich `-bg` | všechny komponenty. Jsou to RGB trojice, s alfou `rgb(var(--sheet) / .96)` |
| Most shadcn | `--primary`, `--muted-foreground`, `--border`, `--input`, `--ring` … (`shadcn-tokens.css`) | primitiva `ui/` a utility z `@theme` |
| Scéna chaty | PNG z PixelLabu v `features/dashboard/scene/`; pozadí krajiny podle ročního období z data zařízení (jaro 1. 3.–31. 5., léto 1. 6.–31. 8., podzim 1. 9.–15. 11., jinak holá krajina), při sněhové pokrývce zasněžené (#656); `--scene-*` jen pro vektorové doplňky (kouř, okna, noc, sníh, #563; déšť, zatažená obloha, blesk, #609; mlha, soumrak a svítání, #610) | jen `features/dashboard/CabinScene.tsx` (Přehled a hero landing page, #700); plch v prázdných stavech viz kapitola 4, plch s mapou na 404 viz kapitola 5; obrázek náhledu odkazu `public/og-image.png` (letní scéna 4× ostře s claimem, #698) skládá z PNG skript `scripts/og-image/generate.mjs` |
| Legacy aliasy | `--color-*` | **deprecated**. Nový kód je nepoužívá, stávající výskyty jsou v allowlistu (#450) |

### Jak token použít

- **TSX:** utility z `@theme`: `bg-primary`, `text-primary`, `bg-accent`, `bg-destructive`, `text-muted-foreground`, `border-input`, `ring-ring`, `bg-sheet`, `bg-inset`, `border-rule-soft`, `shadow-lift`. Token bez utility se píše zkratkou Tailwindu 4 `text-(--text-muted)`, `hover:bg-(--brand-primary-hover)`, `min-h-(--touch-target-min)`.
- **CSS:** `var(--token)`. Inline `style` jen s `var(--token)`.
- **Mezery:** v TSX škála Tailwindu (násobky 4 px), v CSS `--space-xs` … `--space-3xl` (4–48 px).
- **Z-index:** jen škála `--z-*`, nikdy surové číslo.

### Role barev a ploch

| Role | Token / utility |
|---|---|
| Hlavní text | `--text-main` (teplý inkoust) |
| Vedlejší text, popisky | `--text-muted` (kontrast ≥ 4,5 : 1 hlídá `mutedTextContrast.test.ts`) |
| Placeholder, zakázaný text | `--text-placeholder`, `--text-disabled` |
| Text na zelené / červené / barvě člena | `--text-on-primary`, `--text-on-danger`, `--text-on-member` (iniciála v avataru) |
| Hlavní akce, aktivní navigace, odkaz | `bg-primary` / `text-primary`, hover `--brand-primary-hover` |
| Zvýrazněná / vybraná plocha | `bg-accent` (`--brand-primary-light`, 10 % Jedle v papíru) |
| Hover řádku | `--bg-hover` |
| Karta | `bg-sheet` + `border-rule-soft` + `shadow-lift` |
| Vnořené pole v kartě (dny, záložky) | `bg-inset` |
| Podklad pod kartami | `--bg-app-backdrop` (řeší shell, stránka ho nenastavuje) |
| Chyba, úspěch, varování, info: ikona a rámeček | `--status-error` / `-success` / `-warning` / `-info`. Úspěch a varování mají na papíře jen 2,9 / 2,8 : 1, jejich ikona proto nenese význam sama (vždy s textem); samostatná ikona nebo rámeček stavu bere `rgb(var(--ok))` / `rgb(var(--low))` (5,5 / 6,0 : 1). Plnou výplň s textem má jen chyba: `bg-destructive` + `--text-on-danger` (4,8 : 1); bílá na úspěchu a varování neprojde (3,3 / 3,2 : 1), info by prošlo (5,2 : 1), ale plná výplň je vyhrazená chybě (tichý tón, §1) |
| Text chyby na světlém podbarvení (souhrnná hláška formuláře) | `--status-error-dark` na `--status-error-light` (6,8 : 1) |
| Text chyby na papíře (chyba pole, `role="alert"`) | `--status-error-dark` (7,3 : 1). `--status-error` jako text na papíře nestačí (4,3 : 1) |
| Stavové štítky: zásoby a plyn (Dostatek · Dochází · Došlo), úrovně logu (chyba · varování · info) | v pořádku `rgb(var(--ok))` na `--ok-bg`, dochází / varování `--low` na `--low-bg`, došlo / chyba `--empty` na `--empty-bg`, info `--text-muted` na `bg-sheet` |

`--bg-card` (bílá) je legacy povrch. Nová karta je papír, ne bílá.

**Proč štítek nebere `--status-*`:** text v barvě stavu na jejím `-light` podbarvení nedosáhne kontrastu 4,5 : 1 (WCAG AA): úspěch 3,0, varování 2,9, chyba pod 4 a info 4,2 : 1. Štítky proto berou tóny `--ok` / `--low` / `--empty`, ztmavené tak, aby na svém podbarvení (14 % tónu v papíru karty) měly 4,6 / 4,9 / 4,6 : 1; hlídá to `statusBadgeContrast.test.ts`. Info nemá vlastní tón, je tichý: tlumený text na papíře. `--status-*` zůstává pro ikony a rámečky.

### Co se nepíše

- Surový hex nebo `rgb()`/`rgba()` s čísly mimo soubory s definicí tokenů. `rgb(var(--sheet))` je token, ne surová barva.
- Barvy z palety Tailwindu (`slate-*`, `emerald-*`, `teal-*`, `red-600`, `bg-white` …). Nový kód bere barvu jen z tokenů. `emerald-*` a `teal-*` hlídá guard `emeraldTeal`, `slate-*`, `emerald-*` a `bg-white` guard `coldPalette` a ESLint.
- Barevný levý okraj karty, pole, citace nebo řádku (guard `leftStripe`).
- `backdrop-blur` na obsahové kartě. Sklo jen jako akcent: modál, overlay, toast, lišta (`lightSurfaces.test.tsx`).

### Breakpointy a styly

- Jen Tailwind `md` (768 px) a `lg` (1024 px). Mobil je pod `md`, desktopový rám od `md`, široký desktop od `lg` (`WIDE_DESKTOP_QUERY`). V CSS a `matchMedia` jen `min-width: 768px` / `1024px`, pro „pod“ `max-width: 767px` / `1023px`. Container query (`@max-[280px]:`) breakpoint není. Legacy páry `max-width: 768px` / `min-width: 769px` a ostatní šířky jsou v allowlistu (#450).
- Jediná výjimka je uvnitř `Modal`: do 640 px se zobrazí jako bottom sheet (#453). Obrazovky si vlastní práh nezavádějí.
- Nový soubor `.css` nevzniká. Nový vzhled se píše utilitami Tailwindu nad tokeny v TSX. Stávající CSS se mění jen při převodu obrazovky.

## 3. Typografie

- **Plus Jakarta Sans** (`--font-family`) v řezech **400, 500, 600 a 700**, víc se nenačítá (`index.html`). Řez 800 a 900 i utility `font-extrabold` a `font-black` se nepíšou, prohlížeč by tučnost dopočítával (guard `fontWeight`).
- Charakterové písmo pro nadpisy se nepoužívá (pravidlo C3 z fáze 4 je zrušené). Další rodinu písma přidává jen uživatel.
- **Kalam** (`--font-diary`) jen v Deníku pobytů, tedy v `styles/diary.css`: zápisník (hlavička, datum, text zápisu), náhled zápisu, data složek a prázdný stav deníku. Jinde se ruční písmo nepoužívá (guard `diaryFont`).

### Typová škála

Vybírá se role, ne velikost v pixelech. Utilita `text-<role>` nastaví velikost, řez, výšku řádku a prostrkání. Barvu nenese, ta se píše zvlášť (`text-(--text-main)`, `text-(--text-muted)`), eyebrow navíc `uppercase`. V CSS se použije uvedený token velikosti a řez.

| Role | Utilita | Prvek | Velikost | Řez | Barva |
|---|---|---|---|---|---|
| Titulek stránky | `text-page-title` | `h1` v `PageHeader` | `--font-size-2xl` (24 px) | 700 | `--text-main` |
| Nadpis karty | `text-card-title` | `h2` (vnořený `h3`) | `--font-size-base` (16 px) | 600 | `--text-main` |
| Tělo | `text-body` | odstavec, položka seznamu | `--font-size-base` (16 px) | 400 | `--text-main` |
| Popisek | `text-label` | popisek pole, nápověda, text pod hodnotou | `--font-size-sm` (14 px) | 500 | `--text-muted` |
| Meta | `text-meta` | čas, autor, počet | `--font-size-sm` (14 px) | 400 | `--text-muted` |
| Eyebrow | `text-eyebrow uppercase` | krátký štítek nad nadpisem nebo hodnotou, stavový štítek (ten bere tón z §2) | `--font-size-sm` (14 px) | 700, kapitálky, prostrkání 0,06em | `--text-muted` |

- Minimum je 14 px, běžný text 16 px (G3). `--font-size-xs` je alias pro 14 px a ani utilita `text-xs` menší písmo nedá (`textAndTouchTokens.test.ts`).
- **Nadpisy karet ve větné velikosti písmen** („Visí na tobě“, „Na chatě teď“). Kapitálky s prostrkáním patří jen eyebrow štítku a stavovému štítku (rozhodnutí #425).

## 4. Ikony

- Jen `lucide-react`. Jinou ikonovou sadu zakazuje ESLint `no-restricted-imports`. Emoji ani unicode dingbaty nejsou ikony (guard `uiDingbat`).
- Velikosti jen **16, 20 a 24 px**: 16 v textu a v tlačítku s textem, 20 jako samostatná ikona (ikonové tlačítko, navigace), 24 v `EmptyState`. Stávající 14, 18, 28, 48 px a další odchylky jsou v allowlistu (guard `iconSize`).
- Inline `<svg>` jen z allowlistu: logo, ilustrace landing page, prázdné stavy, pixel art scény chaty (guard `inlineSvg`). Trvalou výjimkou je `GlobalFallback`, který nesmí záviset na lucide.
- **Plch místo ikony v prázdném stavu (#655).** `EmptyState` smí místo ikony nést `image`: statický plch z PixelLabu, 56 × 40 px vykreslený 1× ostře (`image-rendering: pixelated`), dekorativní (`alt=""`), bez pohybu. Povolené obrázky jsou jen tyto (allowlist): `scene/dormouse-notebook.png` (prázdný Deník pobytů), `scene/dormouse-basket.png` (Nákupy bez aktivního seznamu) a `scene/dormouse-camera.png` (Galerie bez alb). Mimo prázdné stavy nese `scene/dormouse-notebook.png` i blok „Od chataře“ na landing page místo fotky autora, 2× ostře (#701, spec #692). Prázdný výsledek hledání nebo filtru má dál ikonu. Bloky Nákupů a Galerie, které ještě nejsou na `EmptyState`, vkládají plcha přes `EmptyStateImage`. Další místo pro plcha je rozhodnutí uživatele (spec #652).
- Každá ikona něco sděluje, dekorace to není. Ikona vedle textu má `aria-hidden`, ikonové tlačítko má `aria-label` a cíl 48 × 48 px.

## 5. Pohyb

- Pohyb vysvětluje, co se stalo, nepředvádí se. Trvání 150–300 ms: `--transition-fast` (0,15 s), `--transition-base` (0,2 s), `--transition-slow` (0,3 s). Ve Framer Motion `duration` 0.15–0.3.
- Vstup `easeOut`, odchod `easeIn`, nikdy lineárně. Animují se `opacity` a `transform`, ne rozměry a pozice (`width`, `height`, `top`, `left`).
- Animuje se otevření a zavření modálu, přidání a odebrání položky seznamu, rozbalení a přepnutí záložky. Přechod mezi routami řeší `AppShell`, stránka ho nepřidává. Změna textu, obnovení dat ani poloha scrollu se neanimují.
- Při `prefers-reduced-motion: reduce` pohyb odpadne nebo se zkrátí na prolnutí.
- **Výjimka „Scéna chaty a maskot“ (#558, #565, #566).** Jen scéna chaty (`CabinScene`) a maskot smí mít pomalé smyčkové a občasné náhodné animace (déšť padá rychleji, jinak by nevypadal jako déšť; blesk je jediný záblesk, jednou za ~8 s), posuny krokované po jednotkách mřížky jako pixel art a postavičky animované přepínáním snímků z pásu (sprite sheet) (`--animate-scene-*` v `@theme`, `shadcn-tokens.css`). Hýbou jen `opacity` a `transform` a stojí, když je stránka na pozadí nebo scéna mimo obrazovku. Vždy respektují `prefers-reduced-motion` a přepínač „Scéna chaty“ s volbou Animovaná / Statická (v „Upravit Přehled“ a v Můj profil, uložené na serveru k uživateli, #687; vypnutý přepínač = scéna ani maskot nejsou): bez uloženého režimu je při `reduce` scéna Statická, výslovná volba platí přednostně. Volba Animovaná / Statická / Skrytá uložená v zařízení z doby před #687 se po přihlášení jednou přenese na server; do té doby a pro nepřihlášené (landing page, 404) platí ona. Maskot na mobilní liště (`NavMascot`, #566) je jediný průchod po horní hraně lišty nejvýš jednou za otevření appky, jen ve stavu Animovaná, s `pointer-events: none` a `aria-hidden`; nevyjde přes otevřené okno, šuplík ani klávesnici. K výjimce patří i plch s mapou na stránce 404 (`NotFoundDormouse`, #657), ale jen jako jediný průchod, ne smyčka: při každém otevření 404 přejde zleva na střed, zastaví se, otočí mapu a zůstane stát na posledním snímku pásu (asi 2,2 s, `--animate-not-found-*`, bez `infinite` a bez `animate-scene-*`, takže výjimku guardu nepotřebuje). Ve stavu Statická (a při `reduce` bez uložené volby) je rovnou v poslední póze, ve stavu Skrytá zůstane ikona. Grafika je varianta MAPA-4 (`scene/dormouse-map-walk.png`, `scene/dormouse-map.png`) 2× ostře, s `pointer-events: none` a `aria-hidden`. Výjimka platí i pro hero landing page (#700): stejná `CabinScene` jako prázdná chata s ročním obdobím z data zařízení, bez počasí a bez volání API; platí volba „Scéna chaty“ uložená v zařízení (pokud tam z doby před #687 zůstala) a `prefers-reduced-motion`. Pravidlo „Klid“ platí pro zbytek appky dál a smyčku jinde zakazuje guard `loopAnimation`.

## 6. Komponenty

Kanonický inventář jsou složky `frontend-v2/src/components/ui/` (primitiva, shadcn + cva přestylovaná na tokeny) a `frontend-v2/src/components/shared/` (kompozity nad primitivy). Rám aplikace je v `components/layout/`. Než vznikne nová komponenta, projdi tyto složky. Duplikát existující komponenty je nález v review. Seznam souborů se sem ručně nepíše, zdrojem je kód.

| Komponenta | Kde | Kdy a jak | Stav |
|---|---|---|---|
| `Button` | `ui/` | Každá akce. `variant` `primary` (výchozí), `secondary`, `ghost`, `danger`. `size` `default` a `sm` (48 px, `sm` s menším odsazením), `lg` = hlavní akce obrazovky 56 px a plně kulatá, `icon` = 48 × 48 px s ikonou 20 px a povinným `aria-label`. `disabled`, `pending` (spinner, `aria-busy`, nejde stisknout znovu), `asChild` pro odkaz se vzhledem tlačítka. Varianta je i v `data-variant`; testy obrazovek čtou ji, ne třídy. `default` a `outline` jsou zastaralé aliasy, nový kód je nepíše. | existuje (#452) |
| `Input` | `ui/` | Pole formuláře, výška 48 px. `invalid` nastaví `aria-invalid` a červený rámeček, text chyby je pod polem a propojí se přes `aria-describedby`. | existuje (#452) |
| `Textarea` | `ui/` | Víceřádkové pole, vzhled a `invalid` jako `Input`. Výšku řídí `rows`, nejméně 48 px. | existuje (#526) |
| `Select` | `ui/` | Výběr jedné z pevných voleb (`<option>` v potomcích), vzhled a `invalid` jako `Input`, výška 48 px, šipka je ikona 16 px. `className` dostane obal (šířka, mřížka). Nativní `<select>` nový kód nepíše. | existuje (#651) |
| `Checkbox` | `ui/` | Zaškrtávací políčko 20 px v barvě Jedle. Obalí ho `<label>` s `min-h-(--touch-target-min)`, text labelu je jeho jméno. | existuje (#526) |
| `DropdownMenu` | `ui/` | Kebab menu akcí nad položkou, ovladatelné klávesnicí i dotykem: `DropdownMenuTrigger asChild` s `Button variant="ghost" size="icon"`, `DropdownMenuItem` (48 px, `variant="danger"` pro Smazat), `DropdownMenuSeparator` (Smazat oddělit od ostatních akcí). Menu je papírová karta nad modálem. | existuje (#452) |
| `Popover` | `ui/` | Jen základ pro `DateField`: papírový panel pod polem nad modálem, Radix obstará polohu, Esc, klik mimo a fokus. | existuje (#762) |
| `Dialog` | `ui/` | Jen základ pro `Modal`. Obrazovky ho přímo nepoužívají. | existuje |
| `Modal` | `shared/` | Každý dialog a krátký formulář. API `isOpen`, `onClose`, `title`, `children`, `footer`, `maxWidth`, `persistent`. Stojí na `ui/dialog`: titulek je přístupné jméno, Esc zavře jen horní dialog, Tab zůstává v dialogu, focus jde na první pole a po zavření zpět. `persistent` blokuje Esc i klik na pozadí, křížek zavírá vždy. Do 640 px bottom sheet. | existuje (#453) |
| `ConfirmDialog`, `PromptDialog` | `shared/` | Potvrzení mazání, opsání slova. Nikdy `window.confirm()` / `window.prompt()`. | existují, staví na `Modal` |
| `DateField` | `shared/` | Pole pro datum (`value` a `onChange` jako `YYYY-MM-DD`, `label`, `min`). Datum jde napsat, tlačítko s ikonou otevře kalendář appky Po–Ne (dnešek obtažený, vybraný den v Jedli): na desktopu `Popover` pod polem, na mobilu sheet `Modal`, na dotyku je pole jen pro čtení a klepnutí otevře kalendář. Klávesnice podle APG Date Picker Dialog, fokus se vrátí do pole. | existuje pro rezervace a dostupnost (#762), další pole s datem zatím nativní |
| `PageHeader` | `shared/` | Hlavička každé stránky (viz vzor Hlavička). `title` (vždy jediné `h1`), `subtitle`, `backTo` (cesta pro odkaz „Zpět“ nad titulkem), `onBack` (tlačítko „Zpět“, když se pohled mění bez změny cesty, např. album v Galerii), `primaryAction` (jedna akce: `label`, `icon`, a `onClick` nebo `to`), `secondaryActions` (`label`, `icon`, `onSelect`, `variant="danger"`) v kebab menu „Další akce“. Smazat patří na konec, menu ho oddělí od předchozích akcí. | existuje (#454) |
| `EmptyState` | `shared/` | Prázdná sekce: `icon` (lucide, vykreslí se 24 px), nebo místo ní `image` (plch z PixelLabu z allowlistu v kapitole 4, 56 × 40 px, ostře, `alt=""`; typ obojí najednou nepustí), `message` (jedna věta), volitelná `action` (stejný tvar jako `primaryAction`, primární tlačítko). `EmptyStateImage` je samotný plch pro staré bloky prázdného stavu, které ještě nejsou na `EmptyState`. | existuje (#454), obrázek (#655) |
| `Card` | `shared/` | Papírová karta `bg-sheet` + `border-rule-soft` + `shadow-lift`, `rounded-2xl`, uvnitř `p-4 md:p-6`. `as` (`div`, `section`, `article`, `li`), `flush` bez vnitřního odsazení pro kartu se seznamem `ListRow` a pro rám bloku v režimu úprav Přehledu (výjimka v kapitole 7). | existuje (#454) |
| `ListRow` | `shared/` | Řádek seznamu, výška aspoň 48 px, `children` = obsah, `action` = slot vpravo (kebab menu nebo jedna ikona lehké položky). `as="li"` uvnitř `<ul>`. Odsazení `px-4 md:px-6` sedí s `Card`, oddělovače dá rodič (`divide-y divide-rule-soft`). Řádek, který je celý odkazem nebo tlačítkem (menu Víc, šuplík profilu), dostane `listRowLinkClass`: ikona 20 px vlevo, text vlevo. | existuje (#454) |
| `FeatureErrorFallback` | `shared/` | Selhání načtení sekce: `title` (co se stalo) + „Zkus to znovu.“, jedno tlačítko „Zkusit znovu“, technické údaje sbalené pod „Podrobnosti pro podporu“. `bare` bez vlastní karty, když leží uvnitř jiné karty. | existuje (#512) |
| `AuthLayout` | `layout/` | Rám veřejných obrazovek mimo landing page: fotka chaty pod závojem, papírová karta, logo a název appky na střed (jediné `h1`), volitelně `subtitle`. Obrazovka s vlastním nadpisem („Pozvánka na chatu“, „Neplatná pozvánka“) ho předá v `title`: nadpis je pak `h1` a název appky nad ním jen text, `AuthStatus` se pod takový nadpis nedává. Karta má víc vzduchu než běžná (`px-6 py-8 md:p-8`). Na mobilu karta začíná pod horním okrajem, od `md` je svisle na střed. Pohled přihlášení / registrace / obnova hesla je v URL (`?view=`). Výsledek nebo slepou uličku (odkaz vypršel, účet ověřen, 404) ukáže `AuthStatus`: ikona 24 px (`icon` + `tone`), nadpis `h2`, věta a tlačítka s cestou dál. Místo ikony smí nést `image`: dekorativní obrázek nebo animovaný prvek, který sám má `aria-hidden` (typ obojí najednou nepustí). Ikona zůstává výchozí, `image` má zatím jen 404 (plch s mapou podle volby „Scéna chaty“, kapitola 5). | existuje pro přihlášení, registraci, obnovu hesla, reset hesla, ověření e-mailu, onboarding, pozvánku a 404 (#525), obrázek v `AuthStatus` (#657) |
| `TwoColumnLayout` | `layout/` | Hlavní sloupec + boční panel na desktopu. Master-detail seznamy jsou výjimka. | existuje |
| Skeletony | `RouteTransitionSkeleton`, `*Skeleton` ve featurách, třídy `.skeleton-*` | Načítání obsahu ve tvaru výsledného rozvržení. | existují |
| Toast | `lib/toast.ts` (`showToast`) | Výsledek akce. Chyby mutací přes `lib/mutationError.ts`. | existuje |

- **Zmrazené legacy třídy:** `.btn` a `.btn-*` (guard `legacyButton`, #452), `page-card`, `glass-card`, `admin-card` a `.card` (guard `legacyCard`, #454), `*-empty-*` (guard `legacyEmptyState`, #454). Nové použití selže v guardu, stávající jsou v allowlistu.
- **Primitiva v `ui/`** jsou jen `Button`, `Input`, `Textarea`, `Select`, `Checkbox`, `DropdownMenu`, `Dialog`, `Popover` (#762) a `Badge` (tichý štítek, např. „Ze zásob“ v řádku nákupu, #221). Ostatní nepoužitá shadcn primitiva #452 smazal. Nové primitivum se přidá až s prvním použitím, rovnou na tokenech.
- **Přesouvatelné bloky (#771).** Karty, které si uživatel sám řadí (zatím režim úprav Přehledu, `OverviewDnd`), mají v hlavičce vždy vidět dvě cesty. Úchyt `GripVertical` (`Button ghost size="icon"`) přetahuje přes `@dnd-kit`: myší, na dotyku po podržení 250 ms (`touch-manipulation`, tah prstem dál posouvá stránku) a klávesnicí (mezerník zvedne, šipky posunou, mezerník položí, Esc zruší; pokyny a oznámení česky). Šipky `ArrowUp` / `ArrowDown` (48 px) jsou na kraji zakázané a fokus po posunu zůstane na nich, u zakázané přejde na úchyt. Místo dopadu ukáže vybledlý blok s čárou `bg-primary` nad ním a zvýrazněný sloupec (`bg-accent`, čárkovaný obrys), prázdný sloupec nabídne „Přetáhni sem blok“. Přesun se uloží hned optimisticky a čtečka dostane „Blok X přesunut, pravý sloupec, pozice 2 ze 4.“. Posun od `@dnd-kit` (inline `transform` a `transition`, při `prefers-reduced-motion` bez přechodu) je jediný inline styl mimo tokeny.
- Surové `<button className=…>` pro akci, surové `<input>`, `<textarea>` a `<select>` se po #452 nepíšou, místo nich `Button`, `Input`, `Textarea`, `Select` a `Checkbox`.

## 7. Vzory

### Rozložení stránky

- Stránka se vykreslí v `<main id="page-container">` z `AppShell`. Shell drží místo pro `MobileHeader` a `MobileNav` (výška `--mobile-nav-height`) a na desktopu šířku a odsazení obsahu. Obal stránky je `p-3 md:p-0`. Spodní odsazení pro navigaci (`pb-20`) se nepřidává.
- Mezery mezi kartami `gap-4 md:gap-6`, uvnitř karty `p-4 md:p-6`. Obsah se nedotýká okrajů karty. Karta v kartě má `rounded-xl`.
- Výjimka: blok v režimu úprav Přehledu (`EditOverview.tsx`) je rám kolem existující karty, ne nová karta, a má `Card flush p-2`, stejně jako jeho náhled při tažení. Plné odsazení by na 360 px zúžilo náhled bloku (#775).
- Výjimka: proužek situací nad Přehledem (`SituationStrip.tsx`) má `Card flush px-3 md:px-4` a pevnou výšku `h-16`. Tlačítka 48 px by se s `p-4` do jednoho řádku pevné výšky nevešla (#790).
- Dotykové cíle ≥ 48 × 48 px (`--touch-target-min`) s rozestupem 8 px (`--touch-target-gap`), hlavní akce obrazovky 56 px (`--touch-target-primary`).

### Hlavička (rozhodnutí #262)

- Každá stránka má jednu hlavičku `PageHeader` a **právě jedno `h1`**, a to titulek stránky.
- Volitelně odkaz „Zpět“ (`backTo`, u pohledu bez vlastní cesty `onBack`) nad titulkem a podtitulek (`subtitle`) pod ním.
- Vpravo **nejvýš jedna primární akce**. Další akce stránky jsou v kebab menu hlavičky.
- Stránka bez viditelného titulku (desktopový Přehled) má `h1` s `sr-only`.

### Vytvoření (rozhodnutí #262)

- **Primární akce v `PageHeader`:** `Button` primary s ikonou `Plus` a textem „Nová rezervace“, „Nové album“, „Nový seznam“. Text je vidět i na mobilu.
- **Rychlé přidání inline** v seznamu pro drobné opakované položky (položka nákupního seznamu, karta v kanban sloupci). Pole s tlačítkem přímo v seznamu, bez dialogu.
- Plovoucí tlačítko (FAB) pro vytváření se nepoužívá. „+“ se nepíše jako znak v textu tlačítka, plus je ikona.

### Akce nad položkou (rozhodnutí #262)

- Úpravy a mazání položky jsou v **kebab menu** (`DropdownMenu` s ikonou `EllipsisVertical`): Upravit, Smazat.
- Akce musí být vidět bez najetí myší. Akce, která se objeví jen při hoveru, na dotyku neexistuje.
- Přímo viditelná ikona je povolená jen pro nejčastější akci lehké položky (odškrtnout nebo odebrat položku nákupního seznamu). Má cíl 48 px a `aria-label`.

### Mazání (rozhodnutí #262)

| Co se maže | Jak |
|---|---|
| Lehká položka (položka nákupního seznamu) | hned, bez potvrzení |
| Všechno ostatní | `ConfirmDialog` s `danger`, potvrzovací tlačítko pojmenuje akci („Smazat“) |
| Hromadné nevratné mazání | `PromptDialog`, uživatel opíše potvrzovací slovo |

Mazání s potvrzením se neprovádí optimisticky, položka zmizí, až server potvrdí. Lehká položka smí zmizet hned (optimisticky s rollbackem).

### Formuláře

- Krátký formulář (zhruba do 5 polí) je v `Modal`, na mobilu jako bottom sheet. Delší formulář má vlastní stránku. Jedinou výjimkou je `ProfileDrawer` (navigační šuplík).
- Popisek nad polem bez dvojtečky. Nepovinné pole má v popisku „(nepovinné)“. Počítadlo znaků jen u pole s limitem.
- Chyba validace se ukáže pod polem, které ji způsobilo, s `aria-invalid`. Toast pro chybu pole se nepoužívá.
- Tlačítka v patičce: primární akce vpravo, „Zrušit“ vedle ní jako sekundární.

### Stavy

Každá obrazovka s daty řeší čtyři stavy:

| Stav | Řešení |
|---|---|
| Načítání | skeleton ve tvaru výsledku. Spinner jen v tlačítku během odesílání |
| Prázdno | `EmptyState`: „Zatím tu nejsou žádná alba.“ + akce „Nové album“ |
| Selhání načtení sekce | `FeatureErrorFallback` s tlačítkem znovu, zbytek stránky funguje. Selže-li víc sekcí najednou, jedna souhrnná hláška s jedním „Zkusit znovu“, které načte všechny |
| Data | obsah |

- Toast jen potvrzuje výsledek akce („Rezervace uložena.“). Chyby pole patří k poli. Výjimka: přesměrování kvůli oprávnění řekne proč („Tohle může jen správce chaty.“, #524).
- Offline a zastaralá data appka přizná a ukáže, odkdy jsou. Co čeká na odeslání, má viditelný stav „Čeká na odeslání“.

## 8. Hlas textů

- **Tykání všude**, i v hláškách z backendu, které se dostanou do UI (#457). Česky, s diakritikou, aktivní hlas.
- **Akce infinitivem:** „Uložit“, „Smazat“, „Zrušit“. **Vytvoření:** „Nový / Nová / Nové X“. **Průběh v první osobě:** „Ukládám…“, „Mažu…“.
- **Toast** je věta v příčestí s tečkou: „Rezervace uložena.“ Vykřičník se nepíše.
- **Chyba** říká, co se stalo a co dělat: „Rezervaci se nepodařilo uložit. Zkus to znovu.“ Neomlouvá se.
- **Prázdný stav:** „Zatím tu nejsou žádná X.“ + akce.
- Velké písmeno jen na začátku věty (i v nadpisech a tlačítkách). Výpustka je znak „…“, ne tři tečky.
- Pojmenování podle uživatele, ne systému („Předávka“, ne „checkout record“). Jeden název akce skrz celý tok („Předat chatu“ → „Chata předána“).
- **Emoji** jen v reakcích chatu, avatarech a textech pro WhatsApp. **Humor** se nepíše, ani v chybových stavech (#512).

## 9. Formáty

Jediný jazyk je čeština (`cs-CZ`). Formátuje jeden modul na `Intl`, **`frontend-v2/src/lib/format.ts`** (#455). `lib/dateUtils.ts` a `formatDate` z `lib/utils.ts` na něj delegují, lokální formátovače ve featurách převedl #456. `date-fns` zůstává jen pro aritmetiku dat, ne pro zobrazení.

| Co | Tvar | Funkce |
|---|---|---|
| Plné datum | 21. 3. 2026 | `formatDate` |
| Krátké datum | 21. 3. | `formatShortDate` |
| Datum se dnem | po 21. 3. | `formatDayDate` |
| Datum s názvem měsíce | 10. prosince, čtvrtek 10. prosince | `formatLongDate` |
| Rozsah v měsíci / přes měsíc / přes rok | 12.–14. 7. / 30. 6. – 2. 7. / 30. 12. 2026 – 2. 1. 2027 | `formatDateRange` (`year: true` přidá rok vždy) |
| Čas, 24 h | 9:40, půlnoc 0:00, se sekundami 9:40:05 (logy, údaje pro podporu) | `formatTime` (`seconds: true`) |
| Částka | 1 234 Kč, celé koruny | `formatAmount` |
| Procenta | 12 % (vstup je hodnota v procentech) | `formatPercent` |
| Názvy měsíců a dnů | březen / března / (k) březnu, po / pondělí | `monthName`, `weekdayName` |
| Počet s tvarem slova | 1 fotka / 2 fotky / 5 fotek, 21 fotek | `formatCount`, samotný tvar `pluralize` |

- Rozsah píše pomlčku „–“ podle české typografie: bez mezer mezi jednoslovnými částmi („12.–14. 7.“), s mezerami mezi víceslovnými („30. 6. – 2. 7.“, tak to už ukazují pobyty, rezervace i přehled). Přes přelom roku má rok u obou dnů, jinak by z rozsahu nebyl poznat.
- Kalendářní den se předává jako `"YYYY-MM-DD"` a zobrazí se přesně tak. `Date`, číslo nebo ISO razítko s časem je okamžik a zobrazí se v pražském čase (`Europe/Prague`) bez ohledu na zónu zařízení.
- `Intl` dává u částek a procent nezlomitelnou mezeru (` `). Testy s ní musí počítat.
- `toLocale*String`, `Intl.DateTimeFormat`/`NumberFormat` a lokální pole s názvy měsíců mimo modul hlídá guard `localFormatter`.

## 10. Vymáhání a allowlist

Co jde ověřit strojově, hlídají guard testy ve `frontend-v2/src/test/`. Skenují zdrojáky přes `import.meta.glob` s `?raw` a běží v `npm test`, preflightu i CI. Zbytek posuzuje `/code-review` podle tohoto dokumentu (odkaz z `CODING_STANDARDS.md`).

**Další guardy:** `lightSurfaces` (plné karty, sklo jen jako akcent), `textAndTouchTokens` (16/14 px, 48/56 px), `mutedTextContrast`, `statusBadgeContrast`, `brandGreen` (kontrast značkové zelené), `themeBridge` (most shadcn).

**Guard `designRules.test.ts`** (pravidla v `designRules.ts`, výjimky v `designAllowlist.json`, #450). Soubory s definicí tokenů (`styles/variables.css`, `styles/shadcn-tokens.css`) jsou mimo rozsah prvních tří pravidel.

| Pravidlo | Co selže |
|---|---|
| `rawColour` | surový hex nebo `rgb()`/`rgba()` s čísly, i jako fallback `var(--x, #hex)` |
| `rawPalette` | `--raw-*` |
| `legacyColorAlias` | deprecated `--color-*` |
| `coldPalette` | `slate-*`, `emerald-*`, `bg-white` (v `className` hlídá i ESLint, výjimky bere ze stejného allowlistu) |
| `breakpoint` | media query mimo 768/1024 px (viz kapitola 2), Tailwind `sm:`, `xl:`, `2xl:`, `min-[…]:`, `max-[…]:` |
| `newCssFile` | každý `.css` pod `src/` kromě `index.css` a souborů s definicí tokenů |
| `localFormatter` | `toLocale*String`, `Intl.DateTimeFormat`/`NumberFormat` nebo český název měsíce jako řetězec v TS/TSX mimo `lib/format.ts` (kapitola 9) |
| `fontWeight` | řez mimo načtené 400/500/600/700 (`font-weight: 800`, `font-extrabold`, `font-black`, `font-light` …) |
| `diaryFont` | Kalam (`--font-diary`) mimo `styles/diary.css` |
| `inlineSvg` | inline `<svg>` v TSX |
| `iconSize` | ikona lucide jinak než 16/20/24 px (`size={…}`, `h-*`/`w-*`/`size-*`) |
| `legacyButton` | třída `btn` nebo `btn-*` v TS/TSX (zmrazený legacy systém tlačítek, místo něj `Button`) |
| `legacyCard` | třída `page-card`, `glass-card`, `admin-card` v TS/TSX, holé `card` v `className`, `cn()`/`clsx()` nebo selektoru (místo nich `Card`) |
| `legacyEmptyState` | třída `<něco>-empty-<něco>` v TS/TSX (místo ní `EmptyState`) |
| `themeVariant` | selektor `.dark`, varianta `dark:`, `@custom-variant dark`, `[data-theme]`, `prefers-color-scheme` nebo `next-themes`, i v souborech s definicí tokenů (kapitola 1) |
| `loopAnimation` | smyčková animace (`infinite`, `repeat: Infinity`, `animate-spin`/`pulse`/`ping`/`bounce`, `animate-scene-*`) mimo Scénu chaty a maskota (kapitola 5) |
| `uiDingbat` | emoji nebo unicode dingbat v TS/TSX mimo řádek komentáře, samotné `×`/`←`/`→` jako obsah prvku (kapitola 4) |
| `emeraldTeal` | `emerald-*` a `teal-*` kdekoli, i v komentářích a definici tokenů |
| `leftStripe` | viditelný levý okraj: `border-left`/`border-inline-start` v CSS, `border-l-*`/`border-s-*` nebo `borderLeft` v TSX |

ESLint `no-restricted-imports` pouští jako ikonovou sadu jen `lucide-react`.

**Přibude:** vykání v hláškách backendu (node:test, #457).

Pravidla allowlistu (pomocník `designGuard.ts`; guardy, které hlídají výskyt v souboru, na něm stojí od #459):

- Stávající porušení jsou v jednom allowlistu **soubor → důvod**, v JSON seskupené `pravidlo → důvod → soubory`. Položka bez důvodu nebo soubor uvedený u pravidla dvakrát selže.
- Guard selže na nový výskyt i na položku allowlistu, která už je čistá. Allowlist se tak smí jen **zmenšovat**.
- Přidat položku jde jen v PR, které ji výslovně zdůvodní (např. nový soubor třetí strany). Review takové PR posuzuje zvlášť.
- Výstup guardu ukazuje počet zbývajících výjimek u každého pravidla. Prázdný allowlist znamená, že „Krok 6 design systém“ v #69 je hotový.
- **Jak allowlist zmenšit:** převeď soubor tak, aby pravidlo neporušoval, a smaž ho ze seznamu u daného pravidla (prázdnou skupinu i s důvodem). Výjimka platí pro celý soubor: dokud v něm zbývá jediný výskyt, položka zůstává, a jakmile je čistý, guard sám vyžádá její smazání. Seznam porušení ukáže dočasné odebrání souboru z allowlistu a `npx vitest run src/test/designRules.test.ts`.
- **Nové pravidlo:** objekt `DesignRule` (jméno, nápověda, `scope`, regex nebo funkce `match`, `keepComments` pro pravidlo, které vidí i komentáře) v `designRules.ts`, příklady do `designRules.test.ts` a stávající porušení pod jeho jménem do `designAllowlist.json`.

## 11. Postup převodu obrazovky

1. Jedna obrazovka = jeden ticket = jeden PR do ~400 řádků. Začíná se rezervacemi (#460–#462). Redesign ticket se nebere, dokud nejsou zavřené jeho blokery (kanonické komponenty a guardy).
2. Najdi soubory obrazovky v allowlistu. To je seznam toho, co převést.
3. Hlavičku nahraď `PageHeader`, akce `Button` a kebab menu, karty `Card`, řádky `ListRow`, prázdné stavy `EmptyState`. Barvy, mezery a písmo převeď na tokeny a typovou škálu, texty a formáty podle kapitol 8 a 9.
4. Odeber převedené soubory z allowlistu. Guard sám selže, když v něm zůstane čistý soubor.
5. Stávající testy obrazovky projdou beze změny. Nový seam se pro převod nezavádí.
6. Zkontroluj obrazovku na 360 px a na desktopu (skill `verify`, screenshoty) a projdi ji agentem `ux-reviewer` (#449).
7. Akceptační kritérium PR: „odpovídá `DESIGN.md`, soubory odebrány z allowlistu“.

Změna tohoto dokumentu jde přes PR s důvodem. Nová barva, písmo nebo vizuální směr je rozhodnutí uživatele, ne agenta.
