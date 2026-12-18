# Testspårbarhetsmatris

**Radvis disposition 2026-12-13:** Samtliga 110 befintliga krav-/scenariorader har
en ny, avgränsad status vid källträdet `0f04587`, med angivna test- och källgränser.
Fördelning: 35 verifierade inom angivet urval, 60 delvis, åtta utan identifierat
riktat test/facit, fyra olösta, två manuella/källkontroller och en ej tillämplig som
separat automatiskt metatest. Detta är inte ett generellt godkännande av alla möjliga
värden. DSP-04:s avrundning har därefter bekräftats som avsedd av användaren;
METAR-12 är tidigare accepterad och C56-17 saknar källfacit. UIREQ-10:s identifierade
guideavvikelser för alternate och väder har därefter rättats. CI:s
fulla körning gäller källträdet; efterföljande test-/dokumentändringar är separat
verifierade enligt [granskningsrapporten](reports/FULL-SUITE-REVIEW-2026-12-13.md).

**Uppföljning efter användarbeslut:** Den ändrade arbetskopian (appversion 0.96.5)
har därefter klarat 55 Node-, 197 Chromium- och 186 iPad/WebKit-tester; 14 avsiktligt
Chromium-specifika PWA-tester hoppades över i WebKit och kördes i Chromium. Den nya
mergebedömningen och kvarstående avgränsningar finns i granskningsrapporten.

**Radvis disposition 2026-12-08:** De 110 aktuella krav-/scenarioraderna nedan
har en status för appkod/testbas vid `b03f569`. Statusen gäller bara det angivna
testurvalet eller den angivna luckan; den är inte ett generellt godkännande av alla
indatakombinationer eller ett nytt självständigt AFM-facit. Refererade assertioner,
avgränsningar och källunderlag ska läsas tillsammans med varje status. Fördelning:
35 verifierade inom angivet urval, 56 delvis, 9 utan riktat test, 5 olösta,
4 manuella/återstår och 1 ej tillämpligt som automatiskt metatest.

Vid granskningen 2026-12-08 var METAR-12/Q-02 och OFF-07 av användaren accepterade för denna merge och planerade
till nästa release. OFF-07/Q-08 har därefter åtgärdats enligt de stängda punkterna nedan. LEG-01/UIREQ-10 omfattar den bekräftade motsägelsen mellan guide
och nästa-leg-funktion; användaren bedömer den som icke blockerande. C56-17 saknar
fastställt oberoende facit för varningsgränsen. Delvis/saknad testtäckning innebär
inte i sig ett påvisat beräkningsfel; se respektive rad för exakt begränsning.

**Aktuell evidens 2026-12-06:** Full-suite-baslinjen är branch `dispatch_feature`, commit
`e78a4c42e00e9ba287ab75a17c52861e5f70f1d0`, appversion 0.94. Katalog, lint, TypeScript,
52 Node-tester, 171 Chromium-tester, 165 iPad-mini/WebKit-tester och airport-kontroll
passerade. WebKit hoppade avsiktligt över 9 Chromium-specifika PWA-fall. Båda npm audit-
kommandona rapporterade noll sårbarheter. Dessa resultat är körbevis för deklarerade
tester, inte automatisk kravverifiering. Se [full-suite review 2026-12-06](reports/FULL-SUITE-REVIEW-2026-12-06.md)
för kommandon, miljö, inventory disposition, kvarstående blockerare och gränser.

**Källansvar:** BE20/B190-arbetsböckerna är externt verifierade enligt användarens
instruktion. Utvecklaren ansvarar för att hålla dem och C56X AFM-källan/datan uppdaterade
för avsedd konfiguration. C56X runtime-datasetet är fullständigt källverifierat mot AFM-
kopian inom verifieringsrapportens deklarerade omfång. Att en full-suite-granskare inte
själv kan styrka AFM-kopians aktualitet eller serienummerstillämplighet är inte i sig en
blockerare; kända källkonflikter ska rapporteras.

**Uppdatering 2026-12-06:** C56X-raderna C56-07/08 och frågorna Q-03/Q-04/Q-07 har förtydligats mot
[AFM-verifieringsrapporten](reports/AFM-C56X-VERIFICATION-2026-12-03.md). Aktuell npm
audit-evidens och åtgärdsstatus för beroendekontrollen finns i QA-06 nedan. Q-03 stängdes
när landningsvisualiseringens avsedda beteende fastställdes: den visar markören för vald
flapsinställning; UP/DOWN-jämförelsen hör till nödreturkortet. Guiden och UIREQ-05 följer
nu detta. Q-07 stängdes
när användarguiden uppdaterades så att MPS-bevarande överensstämmer med implementation och
befintliga testassertioner.

**Tillägg 2026-12-06:** `CALC-09` är korrigerad: tidigare [Full-Suite Review](reports/FULL-SUITE-REVIEW-2026-12-03.md)
dokumenterar användarens instruktion att BE20/B190-arbetsböckerna är externt
verifierade. De används därför som source oracle enligt undantaget i
[TESTING.md](TESTING.md#full-suite-review); motorregressionen jämför slutresultat
för de fyra unika arbetsböckerna, inklusive landningsdistanser. Övriga matrisrader har
också granskats tekniskt. Användaren bekräftar att kravunderlaget är godkänt; öppna
frågor nedan gäller precisering/verifiering, inte väntande kravägar-godkännande.

Test execution instructions and the test review standard are consolidated in [TESTING.md](TESTING.md#test-review-standard). Denna matris är den aktuella tekniska spårbarhetsöversikten. Täckningsbedömningar beskriver testassertionernas avgränsning; de är inte i sig testresultat eller operativt flyggodkännande.

**Uppföljning 2026-12-06:** Krav-/scenarioraderna har granskats en och en mot det godkända underlaget, testdeklarationerna och assertionernas dokumenterade omfattning. B/D/N/M anger teknisk täckning och luckor. Excel-katalogens antal är inte ett mått på kravtäckning.

**Lokal körning 2026-12-03:** Arbetskopia med ocommittade ändringar baserad på `5f307b8`, appversion 0.91. `npm run test:unit`: 45 godkända. `playwright test --project=chromium`: 168 godkända. `npm run catalog:check`: aktuell katalog. WebKit/iPad-projektet och fysisk enhet kördes inte i denna genomgång. En godkänd körning bevisar de valda testernas assertioner, inte att samtliga krav eller AFM-referenser är godkända.

**Komplettering 2026-12-03:** [performance-inputs.spec.js](tests/node/performance-inputs.spec.js) lägger till direkta tester av råa snapshots för båda faserna, giltiga och ogiltiga takeoff-indata samt vindkomponenter med oberoende kardinalexempel. Detta förbättrar INIT-08 och CALC-05, men täcker inte alla fält, flygplanstyper eller oberoende enhetsberäkningar. Täckningsnoteringarna nedan har i 2026-12-06-genomgången granskats mot aktuell dokumenterad assertionstäckning och anger kvarvarande luckor.

**Dispatch, komplettering 2026-12-03:** [dispatch-runway-selection.spec.js](tests/node/dispatch-runway-selection.spec.js) kontrollerar att ett manuellt val av hel avgångsbana inte väljer en intersection, även när data för hel bana saknas. Det första testet misslyckades före korrigeringen i [dispatch-core.js](js/dispatch-core.js) och passerade efteråt. Spårbarheten för Dispatch behöver fortfarande kartläggas fullständigt.

Historisk bakgrund: den ursprungliga matrisen skapades 2026-11-13 mot commit `707ef29` och den dåvarande lokala arbetskopian. Användaren bekräftar att det uppladdade kravunderlaget är godkänt; denna historik påverkar inte godkännandestatusen.

Matrisen kopplar appens beteenden och användarguide till risker, verifierbara scenarier och befintliga tester. Den omfattar BE20, B190 och C56X, båda flygfaserna, data, väder, lokal lagring, offline/uppdatering och testinfrastruktur. Den ändrar inte appen eller testkörningen. Inga tester har körts för att skapa dokumentet. Täckning nedan betyder att testkod finns, inte att senaste körningen passerade.

Matrisen innehåller **90 kärnkrav-/scenariorader** samt 20 tillägg för Dispatch, regression och testinfrastruktur. Den manuella katalogen nedan är ett urval av testdeklarationer, inte hela Excel-katalogen. Q-01, Q-03, Q-04, Q-05, Q-06, Q-07 och Q-08 är stängda; aktuella öppna och accepterade avvikelser framgår av dispositionen ovan. Dessa frågor innebär inte att det uppladdade kravunderlaget väntar på godkännande. Parametrisering gör att antalet körda testfall är större än antalet deklarationer.

## Läsanvisning

Varje krav-ID är avsett att behållas även om testfiler flyttas. Testreferenser som `CAL-03` pekar på katalogen sist i dokumentet med fil och exakt testtitel. Parametriserade testtitlar betecknar flera körda fall. Krav-ID och test-ID är separata namnrymder; exempelvis skiljer kolumnrubriken krav INIT-01 från test INIT-01. Katalogens tillfälliga nummer bör ersättas med stabila ID:n i testerna om spårbarheten senare automatiseras.

**Underlag:** `G` = användarguiden i index.html; `K` = härlett ur nuvarande kod; `H` = repoändring/regressionshistorik; `F` = föreslagen verifiering utifrån risk. Källor i samma rad gäller tillsammans. Kod är bevis för implementation, inte ett oberoende facit för korrekt flygprestanda. Guidepåståenden om AFM och regelverk återges som produktkrav; dokumentet verifierar inte deras operativa giltighet.

**Prioritet:** P0 = risk för missvisande prestanda, fel flygplan/bana eller förlust av fungerande offlineversion; P1 = viktigt användarflöde, dataintegritet eller återhämtning; P2 = presentation och utvecklingsstöd. Prioriteten är ett granskningsförslag.

**Täckning:** B = befintliga direkta assertioner för det avgränsade beteendet; D = delvis, med angiven lucka; N = inget riktat automatiserat test identifierat; M = föreslagen manuell kontroll. B är inte ett påstående om uttömmande kombinationstäckning. `—` betyder ingen identifierad testkoppling. Scenarier och utfall i N/M-rader är förslag som inte är implementerade.

**Nivå:** U = direkt logiktest utan browser; Kt = data-/källkontrakt; I = integration mellan motor, data och UI; E = användarflöde i browser; Enhet = fysisk iPad. I katalogen finns även logiktester som i dag körs i browser; föreslagen nivå får inte förväxlas med nuvarande körmiljö.

## Källregister

**[User Guide](index.html#help-overview)**
- **Innehåll och avgränsning:** Inbyggd guide: `help-reg`, `help-settings`, `help-runway`, `help-saved`, `help-install`, `help-rwcc`, `help-eop`, samt Take-off, Landing, METAR och Common Pitfalls. Versionsbunden till arbetskopian.

**[App och flygplansdefinitioner](js/app-state.js)**
- **Innehåll och avgränsning:** Registreringar, typ, cellmappning, flapval och massintervall; [start och flygplansbyte](js/aircraft-ui.js).

**[Input](js/performance-inputs.js), [gränser](js/performance-limits.js), [resultat](js/results-ui.js)**
- **Innehåll och avgränsning:** Råa indata, full precision i beslut, kort, METAR-validering och diagram.

**[Workbook-data](js/workbook-data.js), [adapter](js/workbook-adapter.js), [motorintegration](js/workbook-engine.js)**
- **Innehåll och avgränsning:** XLSX/HyperFormula, formelkonvertering, återställning och motorutdata.

**[C56X UI](js/c56x-ui.js), [takeoff](data/c56x/calculations.js), [landing](data/c56x/landing-calculations.js), [core](data/c56x/core.js)**
- **Innehåll och avgränsning:** Beräkningar, interpolation, korrigeringar, checklistor och maxmassökning.

**[Flygplatser](js/airport-ui.js), [databas](data/airports.json), [granskningsverktyg](tools/review-airports-json.js)**
- **Innehåll och avgränsning:** Val och intersections, tillgänglighet, OEI, formatkontroll. Ingen extern generated-JSON används som källa här.

**[METAR-parser](js/metar-weather.js)**
- **Innehåll och avgränsning:** Enheter, medelvind, temperatur och tryck.

**[Offline/UI](js/offline-ui.js), [service worker](sw.js), [local service worker cleanup](js/local-service-worker-cleanup.js), [version](version.js)**
- **Innehåll och avgränsning:** Offlineberedskap, versionscache, installation och uppdatering.

**[Testbeskrivning](TESTING.md), [browserkonfiguration](playwright.config.js), [Node-konfiguration](playwright.node.config.js), [CI](.github/workflows/tests.yml)**
- **Innehåll och avgränsning:** Körmiljö, rapporter, täckning och begränsningar.

**[AFM: 12 punkter](tests/references/c56x-afm-figure-4-44.json)**
- **Innehåll och avgränsning:** 56XFM-13, Configuration AA, Figure 4-44, sidor 4-494/495/500/507. Status `VERIFIED`. Exakt jämförelse av distans/VREF/VAPP vid tabellpunkter.

**[Manuellt verifierad tabell](tools/afm-audit/review/landing-distance-level-0ft-20000.verified.json)**
- **Innehåll och avgränsning:** Märkt `MANUALLY_VERIFIED`: 0 ft, 20 000 lb, plan bana. Testet använder 16 temperaturer × 5 vindar = 80 distansvärden. Metadata `verifiedCellCount: 96` är inte antalet distansassertioner; omfattningen behöver dokumenteras.

**[Appbaslinje](tests/references/app-update-regression.json)**
- **Innehåll och avgränsning:** Godkänd regressionsbaslinje observerad i appversion 0.544. Filen säger uttryckligen att den inte är oberoende AFM-verifierad.

**[Hårdkodad AFM engine-baslinje](tests/references/afm-performance-engine-baseline.json)**
- **Innehåll och avgränsning:** Frysta engine-utdata från app v0.96.5 för 255 scenarier över fem registreringar; ursprungliga 155 insamlades 2026-12-13 och 100 tillkom 2026-12-14. App-regression, inte oberoende AFM-verifiering.


## 1. Start, flygplansval och indata

**INIT-DIAGNOSTICS-54 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis verifierad i båda CI-projekten.
  De injicerade startfelen och kontextfälten testas; faktisk läsbarhet och
  återhämtning på installerad fysisk iPad är inte verifierad.
- **Krav och risk:** Issue #54. Identifiera berörda fält och startkontext utan
  onödiga operativa uppgifter; skilj nedladdningsfel från felaktigt datainnehåll.
- **Testkoppling:** [Riktade starttester](tests/initialization-and-limits.spec.js)
  kontrollerar fältnamn, version, navigationstyp, nedladdningsfel, ogiltiga
  flygplatsdata och arbetsboksinnehåll samt att en testsentinel inte exponeras.
- **Status:** Delvis verifierad i Chromium; hur diagnostiken nås och läses på
  fysisk iPad återstår för användaren att kontrollera.

**INIT-TAB-27 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis verifierad i båda CI-projekten för
  testade flikar och fallbackfall. Installerad app och alla möjliga sekvenser på
  fysisk iPad omfattas inte av automatiseringen.
- **Krav och risk:** Issue #27. Senast använd flik återställs; Dispatch används
  när giltigt sparat flikval saknas, även med låst Dispatch och vid flygplansbyte.
- **Testkoppling:** [Starttester](tests/initialization-and-limits.spec.js),
  [Dispatch-test](tests/dispatch.spec.js) och [flygplansbyte](tests/browser-flows.spec.js).
- **Status:** Delvis verifierad i Chromium; installerad app på fysisk iPad återstår.

**INIT-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för det fördröjda SE-LTL-fallet
  i båda CI-projekten; andra laddningsfel omfattas av separata fall.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för SE-LTL. Aktuellt
  [fördröjningsfall](tests/initialization-and-limits.spec.js) kontrollerar dold main,
  initieringsstatus och spärrad registrering före upplåsning; båda CI-projekt passerade.
- **Krav, källa och risk:** G Overview; K `aircraft-ui.init`: inga användbara resultat före synkronisering.
- **Scenario och förväntat utfall:** Fördröj workbook-laddning. Resultaten döljs tills synliga fält och motor hör ihop.
- **Testkoppling / täckning:** INIT-01; B
- **Föreslagen nivå:** I

**INIT-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom starttestets kontrollurval
  för sex registreringar i båda CI-projekten, inte alla konfigurationsfält.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom testets urval. Aktuella
  [startassertions](tests/initialization-and-limits.spec.js) kontrollerar sex
  registreringar, motorval, valda UI-/workbookindata och C56X-startvärden; detta är
  inte ett oberoende facit för varje arbetsbok eller varje konfigurationsfält.
- **Krav, källa och risk:** G Registration; K AIRCRAFT_MODELS: rätt data per registrering.
- **Scenario och förväntat utfall:** Starta SE-LTL, SE-KVL, SE-MJU, SE-MHU, SE-MJV, SE-RIJ utan egna ändringar; header, typ, motor och indata överensstämmer.
- **Testkoppling / täckning:** INIT-03; B för start, inte oberoende verifiering av varje workbook
- **Föreslagen nivå:** I

**INIT-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Det testade typbytet och avbryt/
  bekräfta passerade i CI; en fullständig matris av omvända byten saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Testet kontrollerar BE20→B190→C56X,
  avbryt och bekräfta samt utvalda typkontroller; omvänd/full bytesmatris saknas.
- **Krav, källa och risk:** G Registration; K handleRegistrationChange: typbyte ska bekräftas.
- **Scenario och förväntat utfall:** BE20→B190→C56X: Cancel behåller föregående val; bekräftelse laddar vald typ. Utöka med omvända byten och upprepade klick.
- **Testkoppling / täckning:** FLOW-07; D: full bytesmatris saknas
- **Föreslagen nivå:** E

**INIT-04 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom de testade fallen för
  okänd respektive tillfälligt tom registrering i båda CI-projekten.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom urvalet. Aktuella UI-/REG-
  assertions kontrollerar fel för okänd registrering, bibehållen app och återställning
  av sparad registrering vid övergående tomt val.
- **Krav, källa och risk:** K registreringsfel; H 4d37d37.
- **Scenario och förväntat utfall:** Okänd registrering ger begripligt återställbart fel utan motorbyte; övergående tomt val återställer sparad stödd registrering.
- **Testkoppling / täckning:** UI-07, REG-03; B
- **Föreslagen nivå:** I

**INIT-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Sparad massa/RCC jämförs med UI
  och tillämplig motor för en registrering per familj; alla sparade fält ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuellt
  [återställningsfall](tests/initialization-and-limits.spec.js) jämför massa och RCC
  för en registrering per familj och workbookceller där tillämpligt; det styrker inte
  alla väderfält eller alla byten mellan registreringar och faser.
- **Krav, källa och risk:** G Saved Data; K initializeWorkbookInputs/restorePersistedFormState.
- **Scenario och förväntat utfall:** Sparade väder-/setupvärden återställs till vald motor för en registrering per typ. Utöka med återgång mellan typer och BE20-registreringar.
- **Testkoppling / täckning:** INIT-04, UI-09, FLOW-06; D
- **Föreslagen nivå:** I/E

**INIT-06 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för injicerad korrupt SE-LTL-
  workbook och omladdning i båda CI-projekten, inte alla tänkbara filfel.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för injicerad korrupt SE-LTL-fil:
  [stresstestet](tests/stress.spec.js) kontrollerar dolt main, initieringsfel och
  återställd initieringsstatus efter giltig omladdning.
- **Krav, källa och risk:** K loadData; G Pitfalls.
- **Scenario och förväntat utfall:** Korrupt workbook ger initieringsfel; ersätt med giltig fil och ladda om: beräkning fungerar igen.
- **Testkoppling / täckning:** STRESS-03; B
- **Föreslagen nivå:** E

**INIT-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Startvärden och utvalda typgränser
  kontrolleras; en fullständig fas- och typmatris för min/max/steg återstår.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Start och utvalda mass-/flapvärden
  provas för tre familjer; systematiska exakta min/max/steg för varje fas saknas.
- **Krav, källa och risk:** G mass/flaps; K app-state/aircraft-ui.
- **Scenario och förväntat utfall:** Kontrollera exakta min/max/steg och flapval per typ och fas; inga gamla val från annan typ. BE20 TO 9 200–12 500, LDG 9 000–12 500; B190 10 000–16 600; C56X TO 13 500–20 000, LDG 13 000–20 000 lb.
- **Testkoppling / täckning:** UI-09, INIT-03, FLOW-03; D: riktade ändpunktsassertioner behövs
- **Föreslagen nivå:** U/I

**INIT-08 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Tomt/noll och ogiltig vind testas
  i angivna urval; alla fält och flygplansfamiljer ingår inte i felmatrisen.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Negativ vind provas i båda faser med
  kontroll av workbookceller; direkta tester skiljer tomt, noll och ogiltiga värden.
  Alla fält och flygplanstyper ingår inte i denna felmatris.
- **Krav, källa och risk:** K readPerformanceInputs/handleManualWeatherInput; risk tomt blir noll.
- **Scenario och förväntat utfall:** Tom sträng, blanksteg, 0, negativ vind och ogiltig text skiljs åt; ogiltig vind ändrar inte motorns tidigare indata. Testa båda faser och alla typer.
- **Testkoppling / täckning:** LIMIT-01, STRESS-05, FLOW-09 samt [direkta indatatester](tests/node/performance-inputs.spec.js); D: urvalet omfattar inte samtliga fält och flygplanstyper
- **Föreslagen nivå:** U/I

**INIT-09 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Stresstestet kontrollerar respons,
  återställt vindvärde och page errors, men inte ett nytt beräknat resultat.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Stresstestet återställer giltig vind
  och kontrollerar synliga flikar/inga page errors men inte nytt beräknat resultat.
- **Krav, källa och risk:** K händelsehantering; F återhämtning.
- **Scenario och förväntat utfall:** Snabba flikbyten/extremvärden lämnar appen responsiv utan oinsamlade fel. Följ med giltigt värde och verifiera nytt resultat.
- **Testkoppling / täckning:** STRESS-02, FLOW-09; D: återställda indata och responsivitet kontrolleras, men STRESS-02 verifierar inte ett nytt beräkningsresultat.
- **Föreslagen nivå:** E


## 2. Beräkningar, enheter och gränsbeslut

**CALC-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom direkt testat urval av
  felvärden, noll och numerisk sträng; CI:s Node-svit passerade.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom angivet urval. Den aktuella
  [assertionen](tests/node/performance-limits.spec.js) kontrollerar alla uppräknade
  feltyper samt giltiga 0 och numerisk sträng; Node-jobbet passerade på samma källträd.
- **Krav, källa och risk:** K finiteNumber: felvärden får inte bli giltiga distanser.
- **Scenario och förväntat utfall:** null, undefined, tomt, blanksteg, workbook-fel, NaN, Infinity, objekt, array och boolesk ger null; giltiga numeriska strängar accepteras.
- **Testkoppling / täckning:** LIMIT-01; B
- **Föreslagen nivå:** U

**CALC-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för under/vid/över gräns och
  utvalda saknade värden i direkt Node-test; CI passerade.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom angivet urval. Aktuella
  [direkta assertions](tests/node/performance-limits.spec.js) kontrollerar 99,99,
  100 och 100,01 samt saknad eller ogiltig distans/gräns; Node-jobbet passerade.
- **Krav, källa och risk:** G distanskort; K exceedsDistanceLimit.
- **Scenario och förväntat utfall:** 99,99 / 100 / 100,01 mot 100: inom / inom / överskridet. Saknad distans eller gräns ger okänt, aldrig grönt godkännande.
- **Testkoppling / täckning:** LIMIT-02/03, CAL-07, UI-06; B
- **Föreslagen nivå:** U + I

**CALC-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Precisionsfallen passerade i båda
  browserprojekten; alla workbook-/utdatavarianter är inte verifierade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuella
  [precisionsfall](tests/initialization-and-limits.spec.js) kontrollerar underliggande
  gränsbeslut och visad avrundning för SE-LTL och C56X; motsvarande täckning för varje
  workbook-/utdatavariant är inte fastställd.
- **Krav, källa och risk:** K results-ui/c56x-ui: beslut före avrundning.
- **Scenario och förväntat utfall:** Distans strax över gränsen trots lika avrundade siffror ger rött. Kontrollera även visningens avrundningsregel per motortyp.
- **Testkoppling / täckning:** INIT-05/07; D: riktade precisionsfall finns, men avrundningsregeln är inte verifierad för varje motortyp.
- **Föreslagen nivå:** I

**CALC-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom direkt testad vindtabell
  inklusive gränser och prioritet; CI:s Node-svit passerade.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom angivet urval. Aktuell
  [vindsanningstabell](tests/node/performance-limits.spec.js) omfattar de angivna
  XW-/TW-gränserna, prioritet och nollvind; Node-jobbet passerade.
- **Krav, källa och risk:** K vindkort; G WIND.
- **Scenario och förväntat utfall:** XW vid gräns är tillåten, över gräns röd; TW 9,99/10/10,01 ger amber/amber/röd; XW-överskridande har företräde. Nollvind ska inte bli tailwind.
- **Testkoppling / täckning:** LIMIT-04, INIT-06, UI-06; B
- **Föreslagen nivå:** U + I

**CALC-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda oberoende vindkomponent-
  exempel och källpunkter finns; ett samlat facit för alla enheter saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Parser-, vindkomponent- och AFM-fall
  kontrollerar utvalda enheter och riktningar; samlat oberoende facit för alla angivna
  tryck-, höjd- och längdomvandlingar saknas.
- **Krav, källa och risk:** G väder/enheter; K core och workbook-adapter.
- **Scenario och förväntat utfall:** Oberoende räkneexempel för QNH→tryckhöjd, grader→vindkomponenter, ft→m, Q/A-tryck. Nollhöjd/standardtryck, 0/360°, ±90°, med-/motvind och enhetsgränser.
- **Testkoppling / täckning:** MET-03, AFM-02, CAL-04/06 samt [vindkomponentexempel](tests/node/performance-inputs.spec.js); D: ingen samlad oberoende enhetsverifiering
- **Föreslagen nivå:** U/I

**CALC-06 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Ett INDEX-exempel kontrollerar
  omräkning; en komplett formelsyntaxmatris saknas. Se även issue #47.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-01 och ett INDEX-fall kontrollerar
  utvalda formler och fallback; nästlade uttryck, tom cache och felreferenser saknar
  fullständig syntaxmatris.
- **Krav, källa och risk:** K workbook formelkonvertering.
- **Scenario och förväntat utfall:** Stödda formler bevarar beräkning; ej stödda formler använder avsett cachat värde. Lägg till nästlade INDEX, citat, tom cache och felreferens.
- **Testkoppling / täckning:** UI-01; D: begränsade syntaktiska exempel
- **Föreslagen nivå:** U + I

**CALC-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testade ändringsriktningar
  och finita resultat; det är inte ett oberoende numeriskt facit för alla fall.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för testets samband. Aktuella
  [workbookfall](tests/browser-flows.spec.js) jämför lätt/tung, mot-/medvind och
  finita utdata över RCC 1–6, flap och anti-ice; inte oberoende numeriskt AFM-facit.
- **Krav, källa och risk:** G BE20/B190; K workbooks.
- **Scenario och förväntat utfall:** Massökning och tailwind ger väntad distansriktning; befintligt urval varierar flap, anti-ice och RWCC 1–6 på båda faser.
- **Testkoppling / täckning:** FLOW-04; B för samband/finita resultat, inte AFM-facit
- **Föreslagen nivå:** I

**CALC-08 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. B190-testet kontrollerar standard
  och återställd teknik i UI/motor; oberoende distansfacit för båda saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. B190-testet kontrollerar Rolling-default
  och återställd Static i UI/workbook; oberoende TOR/TOD/ASD-facit för båda saknas.
- **Krav, källa och risk:** G B190 technique; K handle/setup technique.
- **Scenario och förväntat utfall:** Samma startvillkor med Static respektive Rolling ger respektive godkända referensvärden för TOR/TOD/ASD; kontroll påverkar endast B190.
- **Testkoppling / täckning:** UI-09 återställning; D: explicit prestandafacit för tekniker saknas
- **Föreslagen nivå:** U/I

**CALC-09 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för de fyra fasta workbookfallen
  och angivna slututdata, inklusive landningsdistanser, i båda browserprojekten.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för fyra fasta workbookfall.
  [Assertions](tests/engine-regression.spec.js) jämför sju start- och fem
  landningsutdata, inklusive båda landningsdistanser, mot lagrade värden med sex
  decimalers precision; externa workbookars aktualitet ägs av utvecklaren.
- **Krav, källa och risk:** F: source oracle för beräkningsresultat.
- **Scenario och förväntat utfall:** BE20/B190-arbetsböckerna är externt verifierade per användarens instruktion. Utvecklaren ansvarar för att hålla arbetsböckerna uppdaterade.
- **Testkoppling / täckning:** [Motorregression](tests/engine-regression.spec.js) täcker slutresultat för alla fyra unika arbetsböcker, inklusive landningsdistanser; B för dessa konfigurationer. Inte en uttömmande inmatningskombinationstäckning.
- **Föreslagen nivå:** I + regressionsreferens

**CALC-10 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom frysta regressionsfall;
  baslinjerna är förändringsdetektorer och inte självständiga AFM-facit.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för godkända fasta app- och
  motorbaslinjefall; de är förändringsdetektorer och inte oberoende flygkällefacit.
- **Krav, källa och risk:** H appuppdateringar; K sparad baslinje.
- **Scenario och förväntat utfall:** Samma kända indata ska reproducera godkända apputdata; avvikelse granskas före ny baslinje.
- **Testkoppling / täckning:** CAL-02, FLOW-03; B, endast regressionsbevis
- **Föreslagen nivå:** I

**CALC-11 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda ogiltiga C56X-indata och
  saknad/återställd workbooktemperatur provas; hela UI-felmatrisen saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. C56X-invalidfall och saknad/återställd
  temperatur i workbook-UI provas; inte varje fel, fas och flygplan i hela UI-kedjan.
- **Krav, källa och risk:** G/kod: okända beräkningar.
- **Scenario och förväntat utfall:** Ogiltig setup, vind, QNH och värden utanför datadomän ger null/definierat fel och tydligt otillgängligt UI, utan gamla gröna kort.
- **Testkoppling / täckning:** CAL-08, FLOW-09; D: UI-kedja för varje fel och typ saknas
- **Föreslagen nivå:** U + I

**CALC-12 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda checklist-/korttillstånd
  provas; en separat fullständig sanningstabell har inte identifierats.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Browser- och korttester visar valda
  överskridanden och okänd data, inte isolerad sanningstabell för alla checkvillkor.
- **Krav, källa och risk:** G EASA Class A checklist; K checkContaminationLogic/takeoffLimitsOk.
- **Scenario och förväntat utfall:** Isolera varje checklistvillkor: distans, V1, kontamination och OEI. Okänt eller underkänt villkor får inte bli pass; gränslikhet enligt respektive regel.
- **Testkoppling / täckning:** FLOW-03/05, UI-06; D: separat sanningstabell saknas
- **Föreslagen nivå:** U/I


## 3. C56X prestanda och maxmassa

**C56-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för rutnätets interna samband;
  positiva distanser och faktorprodukter är inte oberoende facit för varje fall.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för interna samband i aktuellt
  [rutnät](tests/calculations.spec.js): 1 296 fall, positiva distanser och faktorprodukt.
  Detta är inte ett oberoende facit för varje tabellpunkt eller faktor.
- **Krav, källa och risk:** G takeoff; K getC56xTakeoffFieldLengths.
- **Scenario och förväntat utfall:** Flaps 7/15, anti-ice ON/OFF, RWCC 1–6, massa, vind, slope och fluid. Positiva distanser samt exakt faktorprodukt; befintligt rutnät omfattar 1 296 kombinationer.
- **Testkoppling / täckning:** CAL-03/04; B för faktorsamband, inte oberoende tabellvalidering
- **Föreslagen nivå:** U/I

**C56-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Motorns faktorkvot provas; separat
  UI-resultat och källans tillämplighet på varje konfiguration återstår.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Rutnät och kvottest](tests/calculations.spec.js)
  kontrollerar 1,15 i beräkningen; separat UI-resultat och oberoende tillämplighet
  för varje kombination är inte fastställda.
- **Krav, källa och risk:** G deice: faktor 1,15.
- **Scenario och förväntat utfall:** Samma indata med fluid NO/YES ger kvot 1,15; utöka med UI-värde, båda flaplägena och alla RWCC. Type I ska representeras av NO enligt guiden.
- **Testkoppling / täckning:** CAL-03/04, UI-09; D: separat UI-resultatassertion saknas
- **Föreslagen nivå:** U/I

**C56-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. [Scenariobatteriet](tests/afm-performance-battery.spec.js)
  jämför separata AVAILABLE- och INOP-fall med frysta motorutdata. Det är
  regressionsbevis, men saknar en direkt likhetsassertion och ett oberoende facit
  för startdistansens reverserkrav.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktat test saknas. Aktuellt startfältlängdsrutnät
  håller reverserstatus konstant; det jämför inte AVAILABLE mot INOP.
- **Krav, källa och risk:** G takeoff reversers: ingen distanskredit.
- **Scenario och förväntat utfall:** AVAILABLE/INOP ska ge samma redovisade takeoff-distance med övriga villkor lika. Kontrollera separat påverkan på eventuell wet-mass-check.
- **Testkoppling / täckning:** —; N: CAL-03 varierar inte takeoff reversers
- **Föreslagen nivå:** U/I

**C56-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Syntetiska slope-steg och V1 ≤ VR
  provas; ett fullständigt oberoende fartfacit ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Aktuella tester](tests/calculations.spec.js)
  kontrollerar diskreta slope-steg, SHADED och V1-begränsning till VR; de använder
  syntetiska korrigeringsvärden och utgör inte ett komplett oberoende fartfacit.
- **Krav, källa och risk:** G V1; K getC56xV1GradientAdjustment/getC56xTakeoffSpeeds.
- **Scenario och förväntat utfall:** Exakt slope-steg, strax under/över steg, downhill SHADED och domängränser; jämför V1/VR/V2 med oberoende referens.
- **Testkoppling / täckning:** CAL-02 samt [riktade V1-tester](tests/calculations.spec.js) för slope-steg, SHADED och V1-begränsning till VR; D: oberoende V1/VR/V2-facit saknas
- **Föreslagen nivå:** U/I

**C56-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Pathklassning provas i UI-test;
  oberoende facit för de specifika turning-korrektionerna har inte identifierats.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-testet verifierar benämning av
  climb path, inte självständigt de angivna vikt- och gradientkorrektionerna.
- **Krav, källa och risk:** G climb; K getC56xSecondSegmentClimbGradient.
- **Scenario och förväntat utfall:** Straight/Turning/saknat climb path. Vid 19 323 lb och strax över verifieras vikt ×1,035 respektive minus 1,2 procentenheter; Straight oförändrat, saknat märks antaget.
- **Testkoppling / täckning:** UI-06 testar pathklassning, inte korrigeringsvärden; D
- **Föreslagen nivå:** U + I

**C56-06 / P0**
- **Granskning 2026-12-17, 46f1f74:** Saknad riktad fullständig pass/fail/
  unknown-matris kvarstår; allmänna flöden är inte ett separat gränsfacit.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktad fullständig pass/fail/unknown-matris
  saknas fortfarande; generella flöden är inte ett separat facit för wet-mass-gränsen.
- **Krav, källa och risk:** K getC56xWetRunwayMassLimit/checklist.
- **Scenario och förväntat utfall:** RWCC 6 respektive 1–5, tillgängliga/saknade distanser, massa vid/över gräns och beräkningsfel; pass/fail/unknown åtskilda.
- **Testkoppling / täckning:** —; N
- **Föreslagen nivå:** U/I

**C56-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom samma 12-punktsurval;
  [AFM-testet](tests/afm-landing.spec.js) passerade i Chromium och iPad-mini/WebKit.
  Två punkter jämför även avlästa formulärvärden, motorindata och visade resultat.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom 12-punktsurvalet mot den
  [källverifierade fixturen](tests/references/c56x-afm-figure-4-44.json); två fall
  går även via synliga formulär. [AFM-testet](tests/afm-landing.spec.js) passerade i
  båda CI-projekt. Revisionens flygplansspecifika giltighet är utvecklarens ansvar.
- **Krav, källa och risk:** G Landing Required distance; AFM Figure 4-44.
- **Scenario och förväntat utfall:** 12 exakta tabellpunkter: distans ft, VREF och VAPP exakt lika referens; två punkter även från synliga UI-indata till UI-resultat.
- **Testkoppling / täckning:** AFM-01/02; Figure 4-44 runtime-datasetet är källverifierat i [AFM-rapporten](reports/AFM-C56X-VERIFICATION-2026-12-03.md). Fixturemetadata anger denna källverifiering; AFM-revision/serienummerstillämplighet för en viss maskin ligger utanför verifieringen.
- **Föreslagen nivå:** I/E + referensgranskning

**C56-08 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för de 80 lagrade cellerna genom
  [landningstestet](tests/calculations.spec.js) i båda CI-projekten. Det är inte
  en verifiering av tillåten landningsmassa vid 20 000 lb.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för 80 celler vid 0 ft och
  20 000 lb. [Assertionen](tests/calculations.spec.js) jämför exakt med den lagrade
  visuellt granskade tabellen; det verifierar inte tillåten landningsmassa.
- **Krav, källa och risk:** Manuellt verifierad Figure 4-44-tabell.
- **Scenario och förväntat utfall:** Samtliga 80 lagrade distansvärden vid 0 ft/20 000 lb/plan bana ska matcha exakt. Det bevisar inte tillåten landningsmassa.
- **Testkoppling / täckning:** CAL-01; B för denna deltabell. Hela runtime Figure 4-44-datasetet är källverifierat enligt AFM-rapporten.
- **Föreslagen nivå:** U/I

**C56-09 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för 864 testade interna
  faktorprodukter och finita farter; det är inte ett facit för varje fall.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för interna samband i aktuellt
  [864-fallsrutnät](tests/calculations.spec.js), inklusive faktorprodukt och finita
  farter; det är inte ett oberoende facit för varje indatafall.
- **Krav, källa och risk:** G landing; K getC56xLandingPerformance.
- **Scenario och förväntat utfall:** RWCC × reversers × anti-ice × massa × vind × downhill: 864 kombinationer med finita farter och distance × factor = required distance.
- **Testkoppling / täckning:** CAL-05/06; B för interna samband
- **Föreslagen nivå:** U/I

**C56-10 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. INOP jämförs med AVAILABLE i ett
  RCC 4-fall; den fullständiga faktortabellen är inte självständigt verifierad här.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Aktuellt test](tests/calculations.spec.js)
  jämför INOP och AVAILABLE för RCC 4; det verifierar inte samtliga faktorer mot en
  oberoende tabell.
- **Krav, källa och risk:** G reversers landing.
- **Scenario och förväntat utfall:** INOP ger högre faktor i verifierat fall; utöka med oberoende faktortabell för varje RWCC och båda lägena.
- **Testkoppling / täckning:** CAL-06; D: en faktorjämförelse bevisar inte hela tabellen
- **Föreslagen nivå:** U

**C56-11 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda samband och ogiltiga värden
  provas; oberoende interpolationsfacit för hela domänen saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Aktuella tester](tests/calculations.spec.js)
  täcker lutnings-/vind-/massamband och ogiltiga värden; de ger inte ett fullständigt
  oberoende handräknat interpolationsfacit för hela domänen.
- **Krav, källa och risk:** G Figure 4-45/46 och interpolation.
- **Scenario och förväntat utfall:** Plan, uphill, −1/−2 %, mellanpunkter i slope, höjd, massa, temperatur och vind; godkänt handräknat facit, hörn och utanför domänen.
- **Testkoppling / täckning:** CAL-05/06/08; D: samband finns, oberoende mellanpunktsfacit saknas
- **Föreslagen nivå:** U

**C56-12 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Källanknutna fall provar Figure
  4-43 som begränsning, lika gränser och lägsta diagramvärden; saknad tabell och
  hela ON/OFF-matrisen ingår inte i detta urval.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Källanknutna assertions](tests/node/c56x-afm-data-calculations.spec.js)
  kontrollerar Figure 4-43 som begränsning, lika värden och nedre diagramgränser;
  fallet med saknad tabell och hela ON/OFF-matrisen återstår.
- **Krav, källa och risk:** G anti-ice landing; K landing-calculations.
- **Scenario och förväntat utfall:** Max landningsmassa är mindre av climb-/brake-limit; testa vartdera som begränsande, lika, saknad tabell och anti-ice ON/OFF.
- **Testkoppling / täckning:** CAL-05 samt [AFM-literaltest](tests/node/c56x-afm-data-calculations.spec.js) kontrollerar Figure 4-43 som begränsning och lika värden med anti-ice ON; D: saknad tabell och ON/OFF-matris återstår.
- **Föreslagen nivå:** U/I

**C56-13 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Climb-resultat visas i allmänna
  flöden; en separat under/vid/över/null-matris har inte identifierats.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Allmänna flöden visar climb-resultat;
  ett riktat separat under/exakt/över/null-rutnät för båda gradienterna saknas.
- **Krav, källa och risk:** G climb minima 2,5/3,2; K updateC56xLandingClimbCard.
- **Scenario och förväntat utfall:** Approach och landing strax under/exakt/över minimum, var för sig samt null; rött om någon understiger.
- **Testkoppling / täckning:** FLOW-03 allmänt flöde; D: riktat gränsrutnät saknas
- **Föreslagen nivå:** U/I

**C56-14 / P0**
- **Granskning 2026-12-17, 46f1f74:** Saknat riktat oberoende sökfacit kvarstår;
  regressionsutdata ensamma fastställer inte högsta passerande 50-lb-steg.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktat oberoende facit för maxmassökningens
  högsta passerande 50-lb-steg och nästa fallerande steg saknas för alla tre motorer.
- **Krav, källa och risk:** G max take-off mass; K updateMaxTakeoffMass.
- **Scenario och förväntat utfall:** Alla tre typer: högsta tillåtna 50-lb-steg ska klara kriterierna; nästa steg ska fallera eller ligga över max. Jämför med oberoende uttömmande sökning.
- **Testkoppling / täckning:** —; N
- **Föreslagen nivå:** I

**C56-15 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. QNH-rensning och återställning av
  visad maxmassa/marginal provas; ingen-tillåten-massa och alla felvägar återstår.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Återhämtning efter saknat QNH provas;
  ingen-tillåten-massa, felvägar och workbookåterställning för maxmassökningen återstår.
- **Krav, källa och risk:** G maxmasskort; K samma funktion.
- **Scenario och förväntat utfall:** Inga tillåtna massor kontra saknade data ger korrekt None/Not available; marginal rätt tecken; slider, workbookceller och vanliga resultat återställs efter sökning även vid fel.
- **Testkoppling / täckning:** [C56X-återhämtning vid saknat QNH](tests/initialization-and-limits.spec.js) kontrollerar saknade data och återställd massa/marginal; FLOW-02 gäller annan tillgänglighetskontroll. D: ingen-tillåten-massa, felvägar och workbookåterställning saknas för maxmassökningen
- **Föreslagen nivå:** I

**C56-16 / P1**
- **Granskning 2026-12-17, 46f1f74:** Riktad samtidighetsassertion för senaste
  maxmass-setup har inte identifierats i genomgånget testurval.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktad samtidighetsassertion för maxmasskortets
  senaste setup har inte identifierats.
- **Krav, källa och risk:** K scheduleMaxTakeoffMassUpdate; F gammalt resultat.
- **Scenario och förväntat utfall:** Byt snabbt bana, massa och väder medan uppdatering väntar. Maxmasskortets slutresultat ska tillhöra senaste setup.
- **Testkoppling / täckning:** —; N
- **Föreslagen nivå:** I/E

**C56-17 / P0**
- **Granskning 2026-12-17, 46f1f74:** Olöst. En kvalificerad källa och bedömning
  av varningsgräns och instruktionens formulering krävs; ingen siffra godkänns här.
- **Granskning 2026-12-08, b03f569:** Olöst. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Olöst. Oberoende krav/källa för varningsgränsen
  är inte fastställt; kodens numeriska värde godkänns inte enbart genom regression.
- **Krav, källa och risk:** K updateC56xAntiIceOatWarning.
- **Scenario och förväntat utfall:** Testa temperatur vid och på båda sidor om kodens anti-ice-varningsgräns, båda faser och ON/OFF. Fastställ referens/krav innan förväntat tal låses.
- **Testkoppling / täckning:** —; N, öppet kravunderlag
- **Föreslagen nivå:** U/I


## 4. Flygplatser, banor och datakvalitet

**APT-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Tangentbordsval och okänt ICAO
  provas för utvalt startflöde; alla rensningsvägar och båda faser saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [UI-assertions](tests/ui-feature-coverage.spec.js)
  kontrollerar tangentbordsval, banlista och rensad bana vid ZZZZ; alla rensningsvägar
  och båda faserna är inte separat verifierade.
- **Krav, källa och risk:** G ICAO/RWY; K airport-ui.
- **Scenario och förväntat utfall:** ICAO via tangentbord eller suggestion väljer rätt flygplats; runway-listan hör till flygplatsen; okänt ICAO ska inte lämna tidigare giltig bana aktiv.
- **Testkoppling / täckning:** UI-03, FLOW-09; D: samtliga rensningsvägar behöver verifieras
- **Föreslagen nivå:** E

**APT-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. EFHK 04L/WS väljs och posten
  återläses; alla enskilda fält och landningsval verifieras inte separat.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Samma UI-test återläser EFHK 04L/WS
  och rätt intersectionpost; enskilda distanser, höjd, slope och landningsval saknar
  fullständiga separata assertions.
- **Krav, källa och risk:** G Intersection; K getSelectedAirportRecord.
- **Scenario och förväntat utfall:** Byt fullängd↔intersection; rätt TORA/TODA/ASDA, höjd, slope och OEI från vald rad; landning väljer avsedd LDA-rad.
- **Testkoppling / täckning:** UI-03; D: alla fält och landningsval behöver riktade assertions
- **Föreslagen nivå:** I/E

**APT-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Datakontraktet kontrollerar LDA
  eller tre startdistanser; en fullständig fasspecifik filtermatris saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Datatestet kräver LDA eller alla tre
  TO-distanser och numeriskt format; en fullständig fasspecifik UI-filtermatris saknas.
- **Krav, källa och risk:** K runwayRowsForPage/runwayAvailableForPage.
- **Scenario och förväntat utfall:** Endast LDA användbar → landning; kompletta TO-distanser → start. Tomma, noll och ogiltiga distanser ska hanteras enligt fastställt datakontrakt.
- **Testkoppling / täckning:** DATA-01 för datastruktur; D: fasspecifikt UI-filter behöver fixtures
- **Föreslagen nivå:** U/I

**APT-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda ofullständiga/korta banor
  och val av förslag provas; varje avslagsorsak är inte isolerad.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-assertions testar ofullständig/kort
  bana, dolt förslag och valbar bana; varje avslagsorsak och knappspärr är inte isolerad.
- **Krav, källa och risk:** G runway suggestion; K evaluateTakeoffRunwayAvailability.
- **Scenario och förväntat utfall:** Ofullständig och för kort bana blir unavailable med orsak och spärrad Use RWY. Lämplig bana går att välja.
- **Testkoppling / täckning:** UI-04/06; D: knappspärr och varje separat avslagsorsak behöver kontrolleras
- **Föreslagen nivå:** I/E

**APT-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Serialiserade workbookceller är
  oförändrade efter två normala kontroller; injicerat undantag saknas i urvalet.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Testet](tests/browser-flows.spec.js)
  jämför serialiserade workbookceller före/efter normal kortbanekontroll; undantag
  mitt i kontrollen täcks inte.
- **Krav, källa och risk:** K tillfälliga workbookberäkningar.
- **Scenario och förväntat utfall:** Jämför serialiserade inputceller före/efter tillgänglighetskontroll: identiska. Lägg till exception mitt i kontrollen.
- **Testkoppling / täckning:** FLOW-02; D: felvägen saknas
- **Föreslagen nivå:** I

**APT-06 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. OEI-varning visas/rensas för tre
  familjer i utvalda fall; exakt full routingtext har inte separat facit.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuellt REG-test kontrollerar visning
  och rensning av OEI-varning för tre familjer; exakt full routingtext har inget facit.
- **Krav, källa och risk:** G EOP/OEI; H 4d37d37.
- **Scenario och förväntat utfall:** Vald banas OEI-varning uppdateras och rensas vid avmarkering för BE20/B190/C56X. Kontrollera separat exakt Escape Route-text inklusive tomt värde.
- **Testkoppling / täckning:** REG-04; D: full routingtext behöver eget facit
- **Föreslagen nivå:** I/E

**APT-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Allmänna flöden väljer bana;
  en isolerad assertion för endast ändrad höjd/slope/LDA har inte identifierats.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Befintliga fall väljer bana och använder
  synliga C56X-indata men isolerar inte omräkning vid endast ändrad höjd/slope/LDA.
- **Krav, källa och risk:** H 2c95d5d; K updateCustomAirportData/updateC56xLanding.
- **Scenario och förväntat utfall:** Byt landningsflygplats/bana med annan höjd/slope/LDA utan ändrat väder. C56X-resultat ska räknas om direkt från den nya raden.
- **Testkoppling / täckning:** UI-03, AFM-02 indirekt; D: isolerad regression rekommenderas
- **Föreslagen nivå:** I

**APT-08 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom strukturellt datatest;
  detta fastställer inte flygplatsuppgifternas sakriktighet eller aktualitet.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom strukturellt urval. Aktuell
  [assertion](tests/node/airport-data-validation.spec.js) kontrollerar obligatoriska
  fält, format, numerik, heading och fasspecifika distanskrav. Den fastställer inte
  källdatans sakriktighet. CI:s Node-jobb passerade.
- **Krav, källa och risk:** K data/airports.json; H bd3f106.
- **Scenario och förväntat utfall:** Sheet1 icke-tom, obligatoriska kolumner, ICAO/RWY, kontrolltecken, numerik, heading och erforderliga distanser följer kontrakt.
- **Testkoppling / täckning:** DATA-01; B för testets nuvarande kontrakt
- **Föreslagen nivå:** Kt

**APT-09 / P0**
- **Granskning 2026-12-17, 46f1f74:** Riktat transformationstest på fixtures har
  inte identifierats. `airports:check` passerade för den aktuella datafilen.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktat verktygstest saknas; `airports:check`
  passerade för aktuell fil men bevisar inte transformationernas säkerhet på fixtures.
- **Krav, källa och risk:** H formatförlust vid Excel-export; K review-airports-json.
- **Scenario och förväntat utfall:** Strängen 8→08, numerisk 25→"25", 1L→01L; giltigt värde oförändrat. Endast RWY-format ändras, inga rader eller andra cellvärden.
- **Testkoppling / täckning:** airports:review/fix-format finns; N för automatiserat verktygstest
- **Föreslagen nivå:** U/Kt

**APT-10 / P0**
- **Granskning 2026-12-17, 46f1f74:** Riktat test för formatterarens idempotens,
  BOM och felvägar har inte identifierats; aktuell kontroll ändrade ingen data.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktat automatiserat test av idempotens, BOM,
  trasig JSON och oförändrade övriga celler har inte identifierats.
- **Krav, källa och risk:** K granskningsverktyg; F regressionsskydd.
- **Scenario och förväntat utfall:** Fix två gånger är idempotent; BOM bevaras; trasig JSON skrivs inte över; otillåtna värden/dubbletter rapporteras och check får felkod. Testa i temporär kopia.
- **Testkoppling / täckning:** —; N
- **Föreslagen nivå:** Kt

**APT-11 / P0**
- **Granskning 2026-12-17, 46f1f74:** Manuell källaktualitet kvarstår hos
  utvecklaren; strukturell kontroll passerade. Proveniens följs i issue #15.
- **Granskning 2026-12-08, b03f569:** Manuell/återstår. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Sakriktighet/källaktualitet kvarstår hos
  utvecklaren; strukturell kontroll passerade och inga ändringar i airport-datan finns
  sedan föregående granskning. [Issue #15](https://github.com/uppenberg/Beechcraft-Performance-EFB/issues/15)
  följer proveniensfrågan.
- **Krav, källa och risk:** F databaskälla kontra format.
- **Scenario och förväntat utfall:** Granska förändrade rader mot godkänd källdata: ICAO/RWY/intersection, enheter, distanser, heading, höjd, slope, OEI/routing. Dokumentera källa/utgåva/datum och granskare.
- **Testkoppling / täckning:** DATA-01 verifierar endast struktur; M för sakriktighet
- **Föreslagen nivå:** Manuell datagranskning

**APT-12 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom asset-/import- och
  checkoutattributtesternas urval; innehållshash är inte en releasegrind.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom angivet urval. Aktuella
  [asset- och importassertions](tests/node/source-integrity.spec.js) verifierar
  checkout-attribut, filers existens och modullista; releaseövergång provas separat
  i Chromium. Ingen filhash används som releasegrind.
- **Krav, källa och risk:** H 53e12f8/7d723e7.
- **Scenario och förväntat utfall:** Inget återinfört källhashkrav. Modullista och cacheversion är aktuella kontrakt; referensfilers provenance-hash är metadata och ska inte förväxlas med release-gating.
- **Testkoppling / täckning:** SRC-01/02, INIT-02, PWA-05; B för relaterade kontrakt
- **Föreslagen nivå:** Kt/I


## 5. Egna flygplatser och sparade data

**SAVE-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Blandning och källbyte provas i
  utvalda flöden; alla faser och kombinationer av märkning/växling ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Custom och databas blandas med märkning
  i ett stabbat Dispatch-fall; aktivering/avaktivering är inte genomgången för alla faser.
- **Krav, källa och risk:** G Custom Airport; K applyAirportSource. Egna och inbyggda flygplatser ska kunna användas tillsammans utan ICAO-kollision.
- **Scenario och förväntat utfall:** Aktivering lägger till egna banor bredvid databasen och märker egna val CUSTOM. Avaktivering döljer egna banor men behåller de sparade raderna.
- **Testkoppling / täckning:** FLOW-08, UI-05 och DSP-11/12; D: badge och växling har inte verifierats för alla faser och kombinationer.
- **Föreslagen nivå:** E

**SAVE-02 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom testat CRUD-urval;
  ytterligare felhantering provas separat i custom-airport-regressionerna.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom CRUD-urvalet. Aktuella
  [browser- och UI-fall](tests/ui-feature-coverage.spec.js) kontrollerar validering,
  normalisering och ersättning av en post; separat flöde provar skapa till radera.
- **Krav, källa och risk:** G Custom CRUD; K setupCustomAirportUi.
- **Scenario och förväntat utfall:** Skapa, välja, återöppna, redigera, radera; sparad ICAO+RWY ersätts utan dubblett.
- **Testkoppling / täckning:** FLOW-08, UI-05; B
- **Föreslagen nivå:** E

**SAVE-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. De tidigare fältfallen kompletteras
  av [legacy-markup i Dispatch](tests/custom-airport-issues.spec.js), som kontrollerar
  att markup behandlas som text. Alla numeriska fältgränser är inte verifierade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-testet provar ICAO, negativ TORA,
  heading 361 och lagrad Turning; alla fältgränser och markuptext saknas.
- **Krav, källa och risk:** G custom fields; K formvalidering.
- **Scenario och förväntat utfall:** Ogiltiga värden nekas; numeriska enheter och Turning/Straight sparas korrekt. Lägg till alla fältens ändpunkter och text med markup ska förbli text.
- **Testkoppling / täckning:** UI-05; D
- **Föreslagen nivå:** U/I

**SAVE-04 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Representativa fasvärden per familj
  och flikåterställning provas; fullständig korsmatris av typbyten saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Assertions återläser representativa
  TO/LDG-värden för tre familjer; systematisk fas-/typbytesmatris återstår.
- **Krav, källa och risk:** G Saved Data; K persistFormState.
- **Scenario och förväntat utfall:** Separat TO/LDG-state per typ, aktiv flik, registrering, intersection och setup återkommer efter reload utan sammanblandning.
- **Testkoppling / täckning:** FLOW-06, UI-09, INIT-04; D: systematiskt cross-type/cross-phase-test saknas
- **Föreslagen nivå:** E

**SAVE-05 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Trasig sparad data och utvalda
  custom-airport-fel provas; alla gamla eller delvis giltiga scheman är inte täckta.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Stresstestet återladdar trasig JSON och
  kontrollerar att nya indata accepteras; äldre/delvis giltiga scheman är inte uttömda.
- **Krav, källa och risk:** K lagringsläsning; F korruption.
- **Scenario och förväntat utfall:** Trasig JSON/sparad METAR hindrar inte start eller nya indata. Lägg till gammal schemaversion och delvis giltigt objekt.
- **Testkoppling / täckning:** STRESS-01; D
- **Föreslagen nivå:** I/E

**SAVE-06 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. [Custom-airport-tester](tests/custom-airport-issues.spec.js)
  injicerar lagringsfel vid läsning och skrivning, kontrollerar bevarade indata och
  återhämtning. Generella lagringsfel vid start och flygsidornas fulla felmatris
  är inte verifierade av dessa fall.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Dispatch har stubbade lagringsfelsfall,
  men övergripande localStorage-quota-/åtkomstfel och nystart för flygsidorna saknas.
- **Krav, källa och risk:** G lokalt lagrat; F lagringsfel.
- **Scenario och förväntat utfall:** localStorage quota/åtkomstfel ger hanterat resultat; rensad data ger definierad nystart. Förväntad återkoppling behöver beslutas.
- **Testkoppling / täckning:** —; N
- **Föreslagen nivå:** I/Enhet

**SAVE-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Riktat kombinationsfall med custombanor,
  båda faser och releasebyte har inte identifierats; reload och release provas separat.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktat kombinationsfall med sparade custombanor,
  båda faserna och en ny release saknas; vanliga reload- och releasefall är separata.
- **Krav, källa och risk:** G updates retain data.
- **Scenario och förväntat utfall:** Spara egna banor och olika TO/LDG-värden; installera ny release och verifiera allt efter omstart.
- **Testkoppling / täckning:** PWA-tester verifierar release, FLOW-08 vanlig reload; N för kombinationen
- **Föreslagen nivå:** E/Enhet

**SAVE-08 / P1**
- **Granskning 2026-12-17, 46f1f74:** Riktad nätverksassertion för lokala
  beräknings-/customvärden har inte identifierats; blockerade gränser bevisar inte den.
- **Granskning 2026-12-08, b03f569:** Riktat test saknas. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Riktad nätverksassertion för att lokala
  beräknings- och customvärden inte skickas externt saknas; vissa externa gränser stubbas.
- **Krav, källa och risk:** G Overview/Saved Data: lokala beräkningar/data.
- **Scenario och förväntat utfall:** Med kontrollerat nätverk: beräkning skickar inga indata/custom-rader externt. Separera förväntade METAR-/update-anrop.
- **Testkoppling / täckning:** Externa anrop blockeras i många tester men sekretess påvisas inte; N
- **Föreslagen nivå:** I


### Weather and Dispatch regression update — 2026-12-11

- **Scope:** Variable and gust wind, TAF case selection and transfer, directional ranges,
  and weather-age displays. This is a scoped update, not a full-suite or AFM review.
- **Covered by tests:** [metar.spec.js](tests/metar.spec.js) checks variable-wind cards,
  runway changes, reload, gust warnings and manual overrides. [dispatch.spec.js](tests/dispatch.spec.js)
  checks transfer, a single displayed TAF case, gust checks and METAR/TAF expiry.
  [dispatch-taf.spec.js](tests/node/dispatch-taf.spec.js) checks forecast time boundaries
  and ignored directional ranges. [dispatch-calculations.spec.js](tests/node/dispatch-calculations.spec.js)
  keeps checks for all applicable cases and the selected transfer wind.
  [recent-code-regressions.spec.js](tests/recent-code-regressions.spec.js) checks synchronized
  scheduled METAR colors across the three pages.
- **Partial:** The above cases do not cover every aircraft, forecast group combination,
  clock boundary, or physical-device interaction. Existing AFM verification is separate.
- **Retest:** The VRB test checks two reloads without a fresh METAR, including the
  gust warning. Chromium passed after correcting missing-heading and restore persistence handling.

## 6. METAR och banförslag

**METAR-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testade parser- och
  normaliseringsexempel; det är inte en fullständig METAR-syntaxverifiering.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för utvalda rapporter. Aktuella
  [assertions](tests/metar.spec.js) kontrollerar ifyllda KT-fält i båda faser,
  parsad medelvind/vindby, negativ temperatur och A-tryck.
- **Krav, källa och risk:** G METAR; K parser/populateWeather.
- **Scenario och förväntat utfall:** KT fyller tillgängliga fält i båda faser; medelvind används, gust bevaras separat; negativ temperatur och A/Q-tryck parsas korrekt.
- **Testkoppling / täckning:** MET-02/03; B för befintliga exempel
- **Föreslagen nivå:** U + I

**METAR-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom testat urval av giltig,
  ogiltig och ofullständig observation samt bevarade fält.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom testat urval. Aktuella
  [MPS-assertions](tests/metar.spec.js) kontrollerar normalisering i parsern,
  oförändrade fyra väderfält och varning i båda faser.
- **Krav, källa och risk:** K explicit MPS-regel.
- **Scenario och förväntat utfall:** MPS normaliseras för vindanalys men ändrar inget väderfält i kalkylatorn, inklusive OAT/QNH. Varning ska visas.
- **Testkoppling / täckning:** MET-01/03; B
- **Föreslagen nivå:** U + I

**METAR-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. VRB/gust och utvalda UI-övergångar
  provas; alla möjliga fallback-/källkombinationer är inte uttömda.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [VRB-regressionerna](tests/metar.spec.js)
  kontrollerar nu båda faser, tre familjer, banbyte, vindby och återladdning för
  utvalda fall. Metoden 135° relativt banan är en appantagelse; detta test fastställer
  inte ett oberoende operativt krav eller täcker alla vind-/banförhållanden. Guiden
  beskriver fortfarande VRB som 0° och gusthanteringen annorlunda; detta är en öppen
  dokumentationsavvikelse, inte bevis för korrekt operativ vindpolicy.
- **Krav, källa och risk:** G VRB/calm; K parseWeather/suggestRunwayFromMetar.
- **Scenario och förväntat utfall:** VRB representeras med okänd riktning i parsern; kalkylatorns avsedda fallback och råd verifieras separat. Calm ger nollvind och inget banförslag.
- **Testkoppling / täckning:** MET-03/05; D: explicit VRB-UI-fallback behövs
- **Föreslagen nivå:** U/I

**METAR-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för fryst klocka, stationsfel,
  ogiltig tid samt 10/60/61 minuters observationer i testat urval.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom fryst-klocka-urvalet.
  [Assertionerna](tests/metar.spec.js) kontrollerar rätt/fel station, 10/60/61 min
  och ogiltig observationstid. De täcker inte alla datumgränser i METAR-05.
- **Krav, källa och risk:** G åldersgräns; K validateMetar.
- **Scenario och förväntat utfall:** Fel station, gammal rapport, saknad/ogiltig tid nekas; färsk rätt station accepteras.
- **Testkoppling / täckning:** MET-04/06; B för testade fall
- **Föreslagen nivå:** U/I

**METAR-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Minutgränser provas; samtliga
  sekund- och kalendergränser är inte verifierade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuella assertions täcker 10, 60 och
  61 minuter, men inte de separata sekund- och kalendergränserna i detta scenario.
- **Krav, källa och risk:** K UTC-datumbestämning; F tidsgränser.
- **Scenario och förväntat utfall:** Fryst klocka: 59:59, 60:00, 60:01; månad/årsskifte, skottdag, framtid och ogiltigt datum. Exakt 60 minuter accepteras; äldre än 60 minuter avvisas.
- **Testkoppling / täckning:** MET-04 använder fryst klocka och 10/60/61 minuter; D: sekundgränser och kalenderfall saknas.
- **Föreslagen nivå:** U/I

**METAR-06 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda ålders-/färgtillstånd
  provas; alla exakta gränser och återställningsvägar ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. REG-assertions provar 34/36/61 minuter
  och schemalagda färgbyten; varje exakt observationsåldersgräns och restoreväg saknas.
- **Krav, källa och risk:** G färgkodning; K metarAgeColor; H tidigare färgfix.
- **Scenario och förväntat utfall:** Grönt före 35 min, amber från 35, rött från 60 enligt kod; färg åldras även utan fetch och efter restore.
- **Testkoppling / täckning:** REG-02; D: samtliga exakta gränser och restoreväg behövs
- **Föreslagen nivå:** I

**METAR-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Validering och bevarande av
  tidigare väder testas i utvalda felvägar, inte alla käll-/fältkombinationer.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuella [tester](tests/metar.spec.js)
  avvisar ofullständig väderdata och bevarar tidigare fält i båda faser; ogiltig
  hämtad station provas särskilt på Take-off och giltig KT-rapport provas i båda.
  De täcker inte alla felklasser och flygplanskonfigurationer.
- **Krav, källa och risk:** G manuell override; K fetchMetarForAirport.
- **Scenario och förväntat utfall:** Felaktig rapport bevarar manuell väderinmatning; giltig ny rapport skriver över tillgängliga fält enligt guide.
- **Testkoppling / täckning:** MET-02/06; B för befintliga vägar
- **Föreslagen nivå:** I/E

**METAR-08 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Ett fördröjt svar från tidigare
  flygplats avvisas; alla samtidighetsordningar är inte testade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Fördröjt ESSA-svar får inte ersätta
  ESMS i [stresstestet](tests/stress.spec.js); omvänd ordning för samma station saknas.
- **Krav, källa och risk:** K stale-request guard; H METAR-härdning.
- **Scenario och förväntat utfall:** Långsamt svar för flygplats A får inte ändra flygplats B efter byte. Utöka med två svar för samma flygplats i omvänd ordning.
- **Testkoppling / täckning:** STRESS-04; D: samma-station-race saknas
- **Föreslagen nivå:** I

**METAR-09 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Källprioritet och fallback testas
  med styrda svar; ett live ESGG-METAR hämtades manuellt. Inte alla tjänstefel
  eller framtida tillgänglighet är verifierade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587 plus testbeskrivningsändring:** Delvis.
  MET Norway och Netlify används i aktuell kod; Worker-reservkällan är borttagen.
  [Testtiteln](tests/metar.spec.js) och katalogen har korrigerats för att spegla
  den faktiska stubbade källordningen. Live-hosting och alla feltyper är inte bevisade.
- **Krav, källa och risk:** G offline/manual weather; K fetchMetarText.
- **Scenario och förväntat utfall:** Timeout, offline, serverfel och fallback-källans fel ger hanterad status och fortsatt manuell beräkning. Custom ICAO följer samma flöde.
- **Testkoppling / täckning:** MET-06/STRESS-01 samt [METAR-källtester](tests/metar.spec.js) för källordning, gammal rapport och ogiltig reservrapport; D: separat felmatris och verkliga tjänster saknas
- **Föreslagen nivå:** I/E

**METAR-10 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda VRB-, lugn- och sidvindsfall
  provas; alla likvärdiga/nästan likvärdiga banfall är inte uttömda.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Testet](tests/metar.spec.js)
  kontrollerar VRB, calm, ren sidvind och reciprok bana; ett separat nästan-lika-fall
  med oberoende numeriskt facit har inte identifierats.
- **Krav, källa och risk:** G runway suggestion; K suggestRunwayFromMetar.
- **Scenario och förväntat utfall:** Störst motvind föreslås; VRB, calm, ren sidvind/ingen motvind och nästan lika kandidater ger inget entydigt förslag.
- **Testkoppling / täckning:** MET-05; D: nästan lika headwind saknas
- **Föreslagen nivå:** U/I

**METAR-11 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Förslag väljs i båda faser;
  separat assertion för varje uteblivet självbyte har inte identifierats.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-testet klickar förslag i båda faser
  och återläser bana/intersection; separat assertion för frånvaro av automatiskt byte
  genom hela händelsekedjan saknas.
- **Krav, källa och risk:** G Use RWY; K applySuggestedRunway.
- **Scenario och förväntat utfall:** Knappen väljer korrekt bana/intersection för rätt fas och uppdaterar resultat; inget automatiskt byte utan användarhandling.
- **Testkoppling / täckning:** UI-04; D: explicit inget-självbyte behöver assertion
- **Föreslagen nivå:** E

**METAR-12 / P0**
- **Granskning 2026-12-17, 46f1f74:** Olöst käll-/kravfråga, tidigare accepterad
  för merge och spårad i issue #17; ny numerisk vindreferens antas inte här.
- **Granskning 2026-12-08, b03f569:** Olöst. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Olöst och tidigare accepterat för merge;
  [issue #17](https://github.com/uppenberg/Beechcraft-Performance-EFB/issues/17)
  följer upp referenssystemet. Denna granskning fastställer inte ett nytt numeriskt facit.
- **Krav, källa och risk:** G magnetic direction; K direkt användning av METAR-riktning.
- **Scenario och förväntat utfall:** Fastställ avsedd sann/magnetisk referens för vind och runway heading. Lägg oberoende exempel där variationen inte är noll innan algoritmkravet godkänns.
- **Testkoppling / täckning:** —; N, kravfråga Q-02
- **Föreslagen nivå:** Kravgranskning + U/I


## 7. Resultatpresentation och användbarhet

**UIREQ-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda okända och överskridna
  korttillstånd provas; alla indata och motortyper är inte genomgångna.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Okänt resultat visas nu som
  `Not calculated`, inte det historiska `Awaiting performance`. Riktade tester täcker
  utvalda saknade och återställda indata; inte alla indata och motortyper är genomgångna.
- **Krav, källa och risk:** G takeoff/landing cards; K updateRunwayExceedanceCard.
- **Scenario och förväntat utfall:** En enda överskriden distans räcker för rött; korrekt begränsning namnges. Okänt ger Awaiting performance.
- **Testkoppling / täckning:** UI-06, FLOW-03/05, INIT-07; B
- **Föreslagen nivå:** I/E

**UIREQ-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Ett avrundat climb-gränsfall
  provas; fullständig under/vid/över/null-matris saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-testet kontrollerar 2,04 mot 2,06
  och röd gräns; fullständig under/exakt/över/null-matris saknas.
- **Krav, källa och risk:** G climb; K updateClimbCheckCard/updateMissedClimbCard.
- **Scenario och förväntat utfall:** OEI vid/under/över erforderligt värde; saknat Req ger okänt. BE20/B190 missed climb vid 2,5 % och runt gränsen.
- **Testkoppling / täckning:** UI-06 täcker ett avrundningsfall; D
- **Föreslagen nivå:** U/I

**UIREQ-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Nödretur och helbanans LDA provas
  för tre familjer; oberoende facit för varje cell och kombination återstår.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Nödreturtesterna kontrollerar vald
  fullbanas LDA, varningar och invalidering för tre familjer; oberoende facit för varje
  workbookcell och kombination återstår.
- **Krav, källa och risk:** G emergency return.
- **Scenario och förväntat utfall:** BE20/B190 VREF och distans för UP/DOWN kommer från korrekt cell och använder vald avgångsbanas LDA. Kontrollera om guiden förutsätter jämförelse som UI faktiskt utför.
- **Testkoppling / täckning:** FLOW-03 och [nödreturtester](tests/browser-flows.spec.js) testar bland annat helbanans LDA vid intersection samt varningar; D: oberoende cell-/prestandafacit behövs
- **Föreslagen nivå:** I

**UIREQ-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. UI provar över/under två gränser;
  exakt gräns är inte del av detta UI-urval. C56X-motorgränsen provas separat.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuellt test kontrollerar B190/C56X
  över respektive under gränsen; exakt gräns är inte del av UI-testets assertions.
- **Krav, källa och risk:** G overweight warning; K updateLandingOverweightWarning.
- **Scenario och förväntat utfall:** B190 över 16 100 och C56X över 18 700 visar emergency-use-only; vid exakt gräns ingen överviktsvarning.
- **Testkoppling / täckning:** UI-08 testar under/över; D: exakt gräns saknas
- **Föreslagen nivå:** I

**UIREQ-05 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda markörtillstånd och sex
  emulerade bilder granskades; fullständig geometri-/gränsmatris saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuella assertions provar UP/DOWN-vald
  markör och C56X-markör; sex CI-bilder granskades visuellt i iPad-emulering, men full
  geometri och alla gränser är inte verifierade.
- **Krav, källa och risk:** G Runway Visualization; K render*Chart.
- **Scenario och förväntat utfall:** Landningsdiagrammet visar endast markören för vald flapsinställning; baren visar worst case. Nödreturkortet jämför UP/DOWN separat. C56X visar en markör. Null/0/överskridande och olik TORA/TODA/ASDA ska ge begriplig skala.
- **Testkoppling / täckning:** UI-06 bekräftar vald markör för UP respektive DOWN; D: full geometri och visuell review
- **Föreslagen nivå:** I + visuell review

**UIREQ-06 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testad settings-/guide-
  navigation, Escape och deklarerade UI-actions; inte varje möjlig dialogsekvens.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom UI-urvalet. Aktuellt test
  provar settings, Escape/fokus, guideavsnitts existens, navigation och uppdaterings-
  dialog; separat actiontest kontrollerar registrerade handlers.
- **Krav, källa och risk:** G Settings/Guide; K delegated actions.
- **Scenario och förväntat utfall:** Settings, guideavsnitt, stängning och update notice nås via kontroller; deklarerade actionnamn har handlers och inga inline handlers.
- **Testkoppling / täckning:** UI-02, FLOW-01, ACTION-01; B
- **Föreslagen nivå:** Kt/E

**UIREQ-07 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. URI-attributet kontrolleras;
  faktisk överlämning till ForeFlight på fysisk iPad är inte provad.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. UI-assertionen verifierar URI-attributet;
  faktisk öppning av ForeFlight på fysisk iPad är inte provad.
- **Krav, källa och risk:** G ForeFlight.
- **Scenario och förväntat utfall:** Länken `foreflightmobile://` startar ForeFlight och kan öppnas från fysisk iPad med installerad ForeFlight; inget installerat program ska inte blockera appen.
- **Testkoppling / täckning:** UI-02 kontrollerar länk; D, faktisk överlämning M
- **Föreslagen nivå:** E/Enhet

**UIREQ-08 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom emuleringsurvalet. CI:s
  iPad-mini/WebKit-projekt passerade de tre touch-, fokus- och layoutfallen.
  Sex bilder från föregående HEAD med identisk appkod granskades; select-shim
  och skillnader mot fysisk iPad kvarstår.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad i emulering. Tre WebKit-fall provar
  744 × 1133, touchhändelser, fokus, återläst ICAO och horisontella gränser. Sex
  bilder granskades; select-appearance-shim och skillnaden mot fysisk iPad kvarstår.
- **Krav, källa och risk:** TESTING: iPad mini A17 Pro portrait.
- **Scenario och förväntat utfall:** 744×1133, touch/fokus, återläst ICAO, kontroller inom viewport och ingen horisontell overflow för tre typer.
- **Testkoppling / täckning:** IPAD-01; B för emulering, inte fysisk iPad
- **Föreslagen nivå:** E

**UIREQ-09 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. [UI-kontraktstesterna](tests/ui-contract.spec.js)
  kontrollerar tillgängliga namn för väderfält samt setup-, bana- och masskontroller
  för utvalda registreringar i båda faserna. Det ersätter inte kontroll av native
  tangentbord, VoiceOver och dialogfokus på fysisk iPad.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587 plus teständring:** Delvis. Tidigare saknade
  [kontrollnamnstestet](tests/ui-contract.spec.js) C56X trots beskrivningen; SE-RIJ
  har lagts till utan att ta bort övriga registreringar. Det riktade testet passerade
  i iPad-mini/WebKit och Chromium. Fysisk iPad och VoiceOver är fortsatt obeprövade.
- **Krav, källa och risk:** F fysisk användning/tillgänglighet.
- **Scenario och förväntat utfall:** Verklig iPad: tangentbord täcker inte viktiga fält, native select fungerar, zoom/VoiceOver/fokus i dialoger, text utöver färg för fel.
- **Testkoppling / täckning:** [Väderfältens tillgängliga namn](tests/ui-contract.spec.js) kontrollerar namn och enheter i båda faser; D/M: övriga kontrollnamn, fysisk enhet och VoiceOver återstår.
- **Föreslagen nivå:** Enhet

**UIREQ-10 / P2**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Guiden och nästa-leg-dialogen
  granskades. Offline-avsnittet säger att alternates kräver TAF trots att guiden
  och UI också medger Manual; två massavsnitt hänvisar till en sliderinställning
  som inte identifierats. Varje operativt påstående är inte källreviderat.
  Tidigare användarbeslut och öppen vindreferens gäller fortsatt.
- **Användarbeslut efter granskningen:** Alternate 1 krävs, Alternate 2 är valfri;
  VRB och gust ska beskriva kodens beteende. Guiden har uppdaterats. Användaren
  bekräftar att avisningsfaktorn gäller C56X och finns i AFM; ingen faktorändring.
- **Granskning 2026-12-08, b03f569:** Olöst. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Olöst. Next-leg-texten följer testat flöde,
  men guiden anger två valfria alternates trots att Alternate 1 krävs, och beskriver
  VRB/gust annorlunda än aktuella assertions. Vätskefaktorns källformulering kräver
  även kvalificerad granskning mot AFM-rapportens Section VII-avgränsning. Q-02 är
  fortsatt accepterad/öppen; faktisk rotation på fysisk enhet är inte verifierad.
- **Krav, källa och risk:** G och kod hålls samstämmiga.
- **Scenario och förväntat utfall:** Gå igenom alla guideavsnitt mot aktuella labels, regler och synliga funktioner; lös den öppna wind-reference-punkten Q-02. Rotationsbeteende kontrolleras utan att utöka porträttstödet.
- **Testkoppling / täckning:** UI-02 testar navigation, inte innehåll; M
- **Föreslagen nivå:** Dokument-/enhetsreview


## 8. Offline, release och återhämtning

**OFF-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom stubbad installation och
  asset-/importkontroll i CI; fysisk lagringspersistens ingår inte.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom stubbad installationskontroll.
  PWA-testet kontrollerar ready-status och cacheantal; Node-testet kontrollerar att
  deklarerade assets och modulimporter finns. Fysisk enhetslagring ingår inte.
- **Krav, källa och risk:** G Offline readiness; K sw asset list.
- **Scenario och förväntat utfall:** Alla filer för aktuell release installeras, inte bara HTML. Importer och C56X-loaderfiler ingår i offline-listan.
- **Testkoppling / täckning:** PWA-01/03, SRC-02; B
- **Föreslagen nivå:** Kt + E

**OFF-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för injicerat workbookfel,
  retry och omladdning i Chromium; andra nätverksfel är inte uttömda.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för injicerat workbookfel i Chromium:
  felstatus, retry, ny nedladdning och återstart utan initieringsfel kontrolleras.
- **Krav, källa och risk:** G retry; K offline status.
- **Scenario och förväntat utfall:** Workbook-download misslyckas → ej ready; retry efter återanslutning hämtar data och initiering fungerar.
- **Testkoppling / täckning:** PWA-02; B
- **Föreslagen nivå:** E

**OFF-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. C56X offline-reload och
  återanslutning provas i Chromium, inte hela motor-/fas-/enhetsmatrisen.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. C56X startar i simulerat offline-läge
  och återansluter i Chromium; alla workbook-/fas-/customkombinationer och fysisk
  installerad PWA är inte täckta.
- **Krav, källa och risk:** G offline calculations.
- **Scenario och förväntat utfall:** Installerad app startar offline och återansluter för update check. Utöka med varje unik workbook, båda faser, custom-data och väder manuellt.
- **Testkoppling / täckning:** PWA-03; D: full motor-/fasmatris saknas
- **Föreslagen nivå:** E/Enhet

**OFF-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom testserverns simulerade
  releasebyte; verklig publiceringssekvens och framtida artefakt provas inte.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom testserverns releasebyte.
  Chromium-assertions kontrollerar väntande worker, tidigare skal, installation,
  navigering och uppdaterade testmarkörer; faktisk publiceringssekvens bevisas inte.
- **Krav, källa och risk:** K version.js/release-cache; H 7d723e7/cdf6a3f.
- **Scenario och förväntat utfall:** Ny release upptäcks/installas/aktiveras; gammalt shell aktivt tills bytet; version marker blockerar inte kalkylatorstart.
- **Testkoppling / täckning:** PWA-04/05, INIT-02; B
- **Föreslagen nivå:** E

**OFF-05 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för två Chromium-flikar och ett
  simulerat byte; inte alla iPadOS-livscykeltillstånd.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för två Chromium-flikar och ett
  simulerat releasebyte; andra iPadOS-livscykeltillstånd ingår inte.
- **Krav, källa och risk:** K multi-tab activation; H 725dc72.
- **Scenario och förväntat utfall:** Tvångsuppdatering flyttar alla öppna flikar till samma release; vänta på faktisk reload före assertion.
- **Testkoppling / täckning:** PWA-06; B
- **Föreslagen nivå:** E

**OFF-06 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för injicerat installationsfel
  och tidigare snapshot efter offline-reload i Chromium.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för injicerad misslyckad worker-
  installation: tidigare version och synlig app kontrolleras efter offline-reload.
- **Krav, källa och risk:** K atomisk installation.
- **Scenario och förväntat utfall:** Avbruten/misslyckad ny release lämnar föregående fungerande offline-snapshot användbar.
- **Testkoppling / täckning:** PWA-07; B för injicerat fel
- **Föreslagen nivå:** E

**OFF-07 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testade reparations-,
  versionsmismatch- och avbrottsfall; enskilda filers innehåll hashas inte.
- **Granskning 2026-12-08, b03f569:** Olöst. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom testat urval. CI:s Chromiumfall
  kontrollerar matchande version, mismatch, versionsbyte under svar och återhämtning
  vid partiellt lagringsfel. Detta bevisar inte filernas innehåll med hash eller en
  fysisk iPad-installation; publiceringsförutsättningen i Q-08 kvarstår.
- **Uppdatering 2026-12-09:** Åtgärdad för den överenskomna lösningen; Q-08 är stängd med publiceringsförutsättningen nedan.
- **Krav, källa och risk:** K cache repair.
- **Scenario och förväntat utfall:** Saknad fil repareras endast när publicerad releaseversion matchar worker-/cacheversionen; vid mismatch krävs appuppdatering och inga nya bytes skrivs i den gamla cachen.
- **Testkoppling / täckning:** [PWA-tester](tests/pwa.spec.js) kontrollerar reparation i samma release, mismatch, releasebyte under hämtning och otillgänglig versionskontroll. Filinnehåll verifieras inte med hash.
- **Föreslagen nivå:** E

**OFF-08 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom befintligt urval av
  utvecklingsportar; ingen fysisk enhet ingår.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för portarna 5500, 4173 och 8080
  i aktuell REG-assertion; inte varje möjlig utvecklingsserverkonfiguration.
- **Krav, källa och risk:** K isLocalDevelopmentHost; H 2c95d5d.
- **Scenario och förväntat utfall:** Endast avsedd utvecklingsport identifieras som Live Server; normal server behåller offline/uppdateringsbeteende.
- **Testkoppling / täckning:** REG-01; B
- **Föreslagen nivå:** U/I

**OFF-09 / P0**
- **Granskning 2026-12-17, 46f1f74:** Fysisk installerad iPad-kontroll inte
  utförd. Chromium-simulering och WebKit-emulering ersätter inte den kontrollen.
- **Granskning 2026-12-08, b03f569:** Manuell/återstår. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Fysisk iPad-kontroll inte utförd. Chromium
  simulerar offline och service-worker-livscykel; frånvaron av enhet är inte ensam
  blockerare enligt full-suite-kriteriet.
- **Krav, källa och risk:** G install iPad; F verklig lagring/livscykel.
- **Scenario och förväntat utfall:** Safari→Add to Home Screen, full stängning, flygplansläge, kallstart, uppdatering och ny kallstart på fysisk iPad mini. Anteckna iPadOS/version och datarelease.
- **Testkoppling / täckning:** —; M; Chromium-SW-test ersätter inte detta
- **Föreslagen nivå:** Enhet

**OFF-10 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Simulerat nedladdnings-,
  versions- och cache-skrivfel provas; alla verkliga lagringsfel ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Chromium provar misslyckad nedladdning,
  partiellt cache write-fel och återhämtning till ny release; alla quota-/eviction-
  och fysisk-enhetskombinationer återstår.
- **Krav, källa och risk:** K persistent storage UI; F eviction.
- **Scenario och förväntat utfall:** Nekad persistens, quota, cache raderad delvis och avbruten installation ger korrekt beredskapsstatus/återhämtning.
- **Testkoppling / täckning:** PWA-02/07/08 delvis; D
- **Föreslagen nivå:** I/Enhet


## Dispatch – kompletterande täckningsinventering

Följande är en avgränsad granskning av aktuella tester och deras assertioner, inte en fullständig kravmatris eller oberoende prestandaverifiering. B/D/N/M använder samma definitioner som ovan; B gäller bara det uttryckligen angivna urvalet. Testernas namn finns i respektive fil och i Excel-katalogen.

**DSP-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Ranking, manuellt banval och
  felande kandidater provas; oberoende prestandafacit för varje bana saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Direkta assertions jämför automatisk
  ranking med explicit bana/intersection, inklusive fel och lika resultat. Oberoende
  prestandafacit saknas för varje bana och flygplan.
- **Scenario:** Godkända banor och manuellt val av hel bana eller intersection
- **Identifierad testtäckning och begränsning:** [Direkta Dispatch-beräkningar](tests/node/dispatch-calculations.spec.js) och [banval](tests/node/dispatch-runway-selection.spec.js) testar ranking, felande kandidater och att vald hel bana inte ersätts av intersection. [Omladdningstestet](tests/dispatch-schedule.spec.js) kontrollerar att manuellt val av bana och intersection återställs efter att flygplatsdatabasen laddats. D: inte ett oberoende prestandafacit för varje flygplan och bana.

**DSP-02 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Nollvind och flera prognosvindar/
  byar provas med styrda kandidater; alla kombinationer är inte källverifierade.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Direkta assertions kräver sannolikt
  vindfall och nollvind samt alla tillämpliga prognoskontroller, även BECMG och byar;
  de stubbade kandidaterna ger inte ett oberoende motorfacit för alla förhållanden.
- **Scenario:** Båda landningsfall, prognosvindar och vindbyar
- **Identifierad testtäckning och begränsning:** [Direkta Dispatch-beräkningar](tests/node/dispatch-calculations.spec.js), [Dispatch-flöden](tests/dispatch.spec.js) testar separata vindfall, vindbyar och exempel för olika flygplan. D: inte alla kombinationer eller oberoende AFM-verifiering.

**DSP-03 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Obligatoriskt/valfritt alternativ,
  ICAO, massa och väderfel provas; inte varje fält/flygplanspar ingår.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Direkta assertions skiljer obligatoriskt
  Alternate 1 från valfritt Alternate 2 och provar ogiltig ICAO, massa och väderfel;
  inte alla ogiltiga värden eller fält/flygplanspar ingår.
- **Scenario:** Ogiltiga indata, obligatoriska destinationer och valfritt Alternate 2
- **Identifierad testtäckning och begränsning:** [Dispatch-beräkningar](tests/node/dispatch-calculations.spec.js), [mass-/RCC-fall](tests/dispatch-schedule.spec.js) och [massgränser](tests/dispatch.spec.js). D: inte alla ogiltiga värden eller flygplan × fält.

**DSP-04 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis inom testat överförings- och
  låsningsurval. Tidigare användarbeslut om avrundning som avsedd gäller fortsatt.
- **Användarbeslut efter granskningen:** Avrundning uppåt vid överföring till
  Take-off och Landing är as designed. Skillnaden i gränsbeslut är därmed inte
  klassad som en defekt eller mergeblockerare; piloten verifierar flygflikarna.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Olöst för massöverföring. Dispatch godtar
  1 lb-steg men flygsidans slider avrundas uppåt till 50 lb. Med syntetisk bana ZZZZ 03
  (ESGG 03-data, LDA 1 512 m), SE-LTL, 11 910 lb, RCC 5, vind 240°/5 kt,
  −6 °C och QNH 1009 beräknade Dispatch 1 509 m och godkände båda vindfall.
  Verifiering ändrade massan till 11 950 lb; Landing visade 1 515 m och `LD Exceeded`.
  Detta är ett reproducerat ändrat gränsbeslut, inte ett självständigt AFM-facit.
  [Överföringskoden](js/dispatch-ui.js#L1025) och
  [befintliga tester](tests/dispatch.spec.js) kontrollerar avrundningen men inte
  likvärdigt Dispatch-/flygsideresultat vid icke jämna slidervärden och bangränser.
- **Scenario:** Endast verifierade värden förs över; äldre svar får inte skriva över dem
- **Identifierad testtäckning och begränsning:** [Dispatch-flöden](tests/dispatch.spec.js) testar överföring för tre registreringar, låsning, återställning och fördröjt METAR-svar. D: inte alla samtidighetsordningar eller registreringar.

**DSP-05 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Felvägar provas med styrda svar;
  ett live ESGG-METAR/TAF hämtades i Chromium, inte hela leverantörsmatrisen.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Automattesterna injicerar väder och
  fel. En manuell kontroll hämtade live-METAR/TAF för ESSA, ESGG och ESNU; detta
  bevisar inte alla leverantörer, fel och framtida tillgänglighet.
- **Scenario:** Uppdatera METAR efter ICAO-inmatning; misslyckad hämtning visar manuell reservväg
- **Identifierad testtäckning och begränsning:** [Dispatch-flöden](tests/dispatch.spec.js) testar uttrycklig uppdatering, simulerat fel och automatisk omräkning. Ett riktat test avvisar dessutom METAR utan vind, temperatur eller QNH innan fält från föregående rapport kan återanvändas. D: nätverkskällorna simuleras; verkliga tjänster och fysisk iPad omfattas inte.

**DSP-06 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda UTC-datum, TAF-perioder,
  ändringsgrupper och fel provas; alla format och kalendergränser ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. TAF- och schematester kontrollerar
  utvalda datum, överlapp och fel, inte alla prognosformat eller kalendergränser.
- **Scenario:** UTC-datum, ETA, tidszonsskifte och TAF-giltighet
- **Identifierad testtäckning och begränsning:** [Datum- och TAF-tester](tests/node/dispatch-taf.spec.js), [schematester](tests/dispatch-schedule.spec.js) och [ETA-/TAF-flöden](tests/dispatch.spec.js). D: utvalda datum och prognosformat, inte alla TAF-varianter.

**DSP-07 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Utvalda manuella ETA-värden och
  återställning provas; alla historiska lagringsformat är inte uttömda.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuellt ETA-flöde prövar manuell
  markering och värde efter omladdning; historiska lagringsvarianter är inte uttömda.
- **Scenario:** Manuellt ändrad ETA behåller värde och manuell markering efter omladdning
- **Identifierad testtäckning och begränsning:** [ETA-flödet](tests/dispatch.spec.js) kontrollerar värde, färg, bakgrund, ram och status efter omladdning; en automatisk ETA behåller status. D: inte alla historiska lagringsformat.

**DSP-08 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Clear, presets och injicerat
  lagringsfel provas; inte alla migrerings- och redigeringssekvenser.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Clear, lokala/centrala presets och
  simulerat lagringsfel provas; alla migrations- och redigeringssekvenser täcks inte.
- **Scenario:** Clear och presets
- **Identifierad testtäckning och begränsning:** [Clear och schema](tests/dispatch-schedule.spec.js), [presetlogik](tests/node/dispatch-presets.spec.js) och [presetflöden](tests/dispatch.spec.js) testar återställning, sparande, inläsning och fel vid lagring. D: inte alla sekvenser och migreringsvarianter.

**DSP-09 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Versions-/invalideringstoken och
  några sena browser-svar provas; alla samtidighetsordningar ingår inte.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Aktuella direkta assertions avvisar
  invaliderade och överskrivna revisionssvar; browserfall täcker några sena svar,
  inte samtliga möjliga samtidighetsordningar.
- **Scenario:** Pågående och överlappande uppdateringar
- **Identifierad testtäckning och begränsning:** [Revision och uppdateringsorkestrering](tests/node/dispatch-calculations.spec.js) testar att inaktuella resultat inte publiceras; [Dispatch-flöden](tests/dispatch.spec.js) testar vissa sena svar och flygplansbyten. D: inte uttömmande samtidighet.

**DSP-10 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Manuella 744 × 1133-flöden och
  CI:s WebKit-emulering ger urvalsbevis; fysisk iPad/VoiceOver är inte provade.
- **Granskning 2026-12-08, b03f569:** Manuell/återstår. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Dispatch-flödet granskades manuellt i
  744 × 1133 Chromium och iPad-projektets touch/layoutfall kördes i WebKit; faktisk
  iPad, native tangentbord och VoiceOver är inte verifierade.
- **Scenario:** Fysisk iPad och human factors i Dispatch
- **Identifierad testtäckning och begränsning:** M: emulering och automatiserade kontroller ersätter inte granskning av fokus, tangentbord, klick/tryck, läsbarhet och arbetsflöde på en verklig enhet.

**DSP-11 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testets blandade EDDN/ESSA-
  scenario med simulerat väder; det är inte ett live-providerbevis.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för ett stabbat EDDN/ESSA-fall i
  [custom-flygplatstestet](tests/custom-airport-dispatch.spec.js); live-provider och
  fysisk enhet ingår inte i just detta fall.
- **Scenario:** Databas- och custom-flygplatser blandas i samma Dispatch-plan; custom-källan är tydligt märkt och väder importeras per ICAO
- **Identifierad testtäckning och begränsning:** [Custom-airport Dispatch-flöde](tests/custom-airport-dispatch.spec.js): EDDN saknas i databasen, ESSA används från databasen, custom-destinationen märks och stubbad METAR/TAF importeras. B för detta scenario; inte live-provider- eller fysisk-iPad-verifiering.

**DSP-12 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testad ESSA-kollision;
  alla normaliserings-/skiftlägesvarianter ingår inte i just det fallet.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad för ESSA-kollision i
  [dubblettestet](tests/custom-airport-dispatch.spec.js); inte separat för alla
  normaliseringsvarianter.
- **Scenario:** Custom-flygplats får inte återanvända ICAO som redan finns i databasen
- **Identifierad testtäckning och begränsning:** [Dubblett-ICAO-test](tests/custom-airport-dispatch.spec.js): ESSA avvisas, fel visas och localStorage förblir oförändrat. B för databas-kollision; normalization/case-varianter är inte separat verifierade.


## Ytterligare aktuellt regressionstäckningsurval

**LEG-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Verifierad för testade avbryt/bekräfta/
  reload-fall i tre familjer; nätverket är simulerat och inte alla inställningar provas.
- **Granskning 2026-12-09, arbetskopiediff:** Verifierad enligt avsedd produktregel.
- **Granskning 2026-12-13, 0f04587:** Verifierad för tre familjers
  [avbryt/bekräfta/reload-fall](tests/next-leg.spec.js) och manuellt B190-flöde;
  Dispatch rensas medan kontrollerade flygsidesvärden behålls.
- **Scenario:** Start next leg rensar Dispatch till en ny plan med Auto-select och behåller Take-off/Landing-värden och banval.
- **Identifierad testtäckning och begränsning:** [Next-leg-flöden](tests/next-leg.spec.js) kontrollerar avbryt/bekräfta, Auto-select i den nya planen och bevarade flygplats-, ban-, mass- och RCC-värden genom omladdning för en registrering per familj. Nätverk simuleras.

**REGBASE-01 / P0**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Fasta workbook- och C56X-utdata
  jämförs; regressionsbaslinjen är inte i sig ett fullständigt oberoende AFM-facit.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. [Motorregressionen](tests/engine-regression.spec.js)
  jämför fyra arbetsböcker och ett C56X-fall med fasta värden; den täcker inte alla
  konfigurationer och appbaslinjen är inte i sig ett oberoende AFM-facit.
- **Scenario:** Oförändrade beräkningar ger kända tidigare motorutdata
- **Identifierad testtäckning och begränsning:** [Motorregression](tests/engine-regression.spec.js) jämför ett urval för fyra workbook-registreringar och C56X med [motorbaslinjen](tests/references/engine-regression.json). D: en appbaslinje är regressionsbevis, inte ett oberoende AFM-facit eller en fullständig domänverifiering.


## 9. Test- och rapportkontrakt

**QA-01 / P1**
- **Granskning 2026-12-17, 46f1f74:** Ej tillämpligt som separat metatest;
  konfiguration och CI visar separata Node-, browser- och statiska lager.
- **Granskning 2026-12-08, b03f569:** Ej tillämpligt för automatiskt metatest. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Ej tillämpligt som separat automatiskt
  metatest. Konfiguration och CI-jobb visar separata Node-, browser- och statiska lager.
- **Krav, källa och risk:** K package/config: testlager.
- **Scenario och förväntat utfall:** Node-test kör utan HTTP-server/browser; browserprojekt inkluderar inte tests/node. Lint/typecheck och båda sviter är tydligt separerade i CI.
- **Testkoppling / täckning:** Konfigurationsgranskning och testdiscovery; N för automatiserat metatest, normalt inget sådant nödvändigt
- **Föreslagen nivå:** CI-review

**QA-02 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. CI-JSON granskades för projekt,
  status och skips och rapportuppladdning finns; faktisk uppladdning vid failure
  har inte injicerats i denna körning.
- **Granskning 2026-12-08, b03f569:** Manuell/återstår. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. CI:s JSON innehåller projektstatus,
  skip och bilagor; workflow laddar upp rapport vid `always()`. Lokal fullkörning
  avslutades inte med slutrapport, så dess konsolstatus får inte beskrivas som full pass.
- **Krav, källa och risk:** K reporters; TESTING.
- **Scenario och förväntat utfall:** Rapport visar projekt, fall, fel, skip och bilagor. Avbruten körning får inte beskrivas som full pass. Kontrollera även artifact-upload vid failure.
- **Testkoppling / täckning:** Reporter-/workflowkonfiguration; M vid CI-verifiering
- **Föreslagen nivå:** CI-review

**QA-03 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom hjälptestens urval för
  scope, nolltäckning och sammanslagning; procentsatsen är inte funktionsbevis.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom helpertestets urval.
  [Assertions](tests/node/coverage-report.spec.js) kontrollerar moduler, utelämnade
  ursprung/datatabeller, nollexekverade filer och sammanslagna observationer.
- **Krav, källa och risk:** K coverage scope/report.
- **Scenario och förväntat utfall:** Nya appmoduler inkluderas; ej laddade filer ger noll; observationer slås ihop. Node, SW, sekundära sidor, workbook och statiska C56X-tabeller ingår inte i Chromium-siffran.
- **Testkoppling / täckning:** COV-01/02; B för helperkontrakt
- **Föreslagen nivå:** U/Kt

**QA-04 / P1**
- **Granskning 2026-12-17, 46f1f74:** Verifierad inom asset-/import- och
  checkoutattributtesternas urval, utan påstående om innehållsautenticitet.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Verifierad inom assetlistans urval.
  [Assertions](tests/node/source-integrity.spec.js) jämför Git-attribut och radslut
  samt kontrollerar att workerlistans filer och modulimporter finns.
- **Krav, källa och risk:** H radslut/assetproblem.
- **Scenario och förväntat utfall:** Checkout-attribut definierar LF för text och binary/-text där tillämpligt; assetlistans filer finns. Inget återinfört SHA-manifest.
- **Testkoppling / täckning:** SRC-01/02; B
- **Föreslagen nivå:** Kt

**QA-05 / P1**
- **Granskning 2026-12-17, 46f1f74:** Delvis. Rapporten skiljer commit, lokal
  körning, CI, projekt och efterföljande dokumentationsändring; automatisk
  krav-ID-rollup saknas.
- **Granskning 2026-12-08, b03f569:** Delvis. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Delvis. Rapporten skiljer CI:s identiska
  källträd, lokal Node-/browserstatus och efterföljande fokuserade teständringar;
  automatisk krav-ID-rollup saknas.
- **Krav, källa och risk:** F reproducerbart bevis.
- **Scenario och förväntat utfall:** Varje körning registrerar commit + dirty diff, appversion, projekt, miljö, urval och run-id. Separata körningar får inte kombineras till påstådd helsvitspass.
- **Testkoppling / täckning:** [Full-suite review 2026-12-06](reports/FULL-SUITE-REVIEW-2026-12-06.md) registrerar HEAD, appversion, miljö, kompletta projektresultat, miljögränser och status. Ingen automatisk krav-ID-rollup; D
- **Föreslagen nivå:** Rapportprocess

**QA-06 / P1**
- **Granskning 2026-12-17, 46f1f74:** Full och `--omit=dev` npm audit gav noll
  rapporterade sårbarheter vid körningen; separat vendored runtime omfattas inte.
- **Granskning 2026-12-08, b03f569:** Verifierad inom angivet urval. Omfattning och kvarstående luckor anges i testkopplingen nedan.
- **Granskning 2026-12-13, 0f04587:** Fullständig `npm audit` och separat
  `npm audit --omit=dev` rapporterade noll kända sårbarheter vid granskningstillfället.
  Resultatet gäller registret och låsfilen då, inte framtida rådgivningar.
- **Krav, källa och risk:** K npm dependency audit; säkerhetsunderhåll av utvecklingsverktyg.
- **Scenario och förväntat utfall:** `npm audit` körs mot aktuell lockfil; sårbara transitive paket uppdateras till patchad, kompatibel version. `npm audit --omit=dev` redovisas separat.
- **Testkoppling / täckning:** 2026-12-06 vid HEAD `e78a4c4`: full audit och `--omit=dev` gav 0 fynd. Installerade ESLint 10.16.0, minimatch 11.0.10 och cross-spawn 7.1.2. Katalog, lint, TypeScript, 52 Node, 171 Chromium och 165 iPad-mini/WebKit passerade; 9 avsiktliga WebKit-skip.
- **Föreslagen nivå:** CI/security review


## Öppna krav- och referensfrågor

Användaren bekräftar att det uppladdade kravunderlaget är godkänt. Punkterna nedan är därför avgränsade frågor om kravtolkning eller verifiering, inte väntande kravägar-godkännanden. Q-01, Q-03, Q-04, Q-05, Q-06, Q-07 och Q-08 är stängda och redovisas efter punkterna.

**Q-02**
- **Observation:** Guiden kallar vindriktningen magnetisk; parsern för vidare rapportens grader utan synlig konvertering.
- **Beslut/bevis som behövs:** Fastställ vindens och banheadingens referenssystem samt avsedd behandling av variation. Underlaget här räcker inte för ett operativt korrekt numeriskt facit. Spåras i [issue #17](https://github.com/uppenberg/Beechcraft-Performance-EFB/issues/17).
- **Berörda krav:** METAR-12, CALC-05

## Stängda punkter

**Q-01**
- **Beslut/åtgärd:** METAR vid exakt 60 minuters ålder accepteras men får röd stale-markering; rapporter äldre än 60 minuter avvisas.
- **Evidens:** validateMetar använder ageMinutes > 60 i [results-ui.js](js/results-ui.js); valideringstestet kontrollerar exakt 60 och 61 minuter i [metar.spec.js](tests/metar.spec.js). Teständringen är dokumenterad; testet är inte markerat som kört här.

**Q-03**
- **Beslut/åtgärd:** As designed: landningsvisualiseringen visar bara vald flapsinställnings markör. Jämförelse av UP/DOWN-resultat görs i nödreturkortet; guiden och UIREQ-05 är uppdaterade till den avsedda skillnaden.
- **Evidens:** [UI-06](tests/ui-feature-coverage.spec.js), [User Guide](index.html#help-runway)

**Q-04**
- **Beslut/åtgärd:** Figure 4-44-fixturens granskningsstatus uppdaterad till `SOURCE_VERIFIED_PER_AFM_VERIFICATION_REPORT`; metadata hänvisar nu till full visuell avstämning av runtime-datasetet. Utvecklaren ansvarar fortsatt för att källkopian är aktuell och tillämplig.
- **Evidens:** [Fixtur](tests/references/c56x-afm-figure-4-44.json), [AFM-verifieringsrapport](reports/AFM-C56X-VERIFICATION-2026-12-03.md)

**Q-05**
- **Beslut/åtgärd:** As designed enligt användarens precisering: maxmassökningen kräver ett gemensamt giltigt V1-värde, beräknad TOR/TOD/ASD får inte överskrida respektive deklarerad TORA/TODA/ASDA, kontaminationskontrollen ska godkännas och climb-gradientvillkoret ska klaras.
- **Evidens:** [takeoffLimitsOk](js/c56x-ui.js:19) och tillhörande beräknings-/checklistaflöde. Detta dokumenterar avsedd logik; det är inte ett självständigt påstående om full EASA PC-A-efterlevnad.

**Q-06**
- **Beslut/åtgärd:** Common Pitfalls anger nu att typbyte kan ske mellan BE20, B190 och C56X och uppmanar till kontroll av registrering och setup efter bytet.
- **Evidens:** [User Guide](index.html#help-pitfalls)

**Q-07**
- **Beslut/åtgärd:** Stängd tidigare: METAR-guiden skiljer mellan KT-import (stödda väderfält skrivs över) och MPS (alla väderfält lämnas orörda); användaren instrueras att kontrollera enheter och värden.
- **Evidens:** [User Guide](index.html#help-metar), [MPS preservation test](tests/metar.spec.js), [parser unit test](tests/metar.spec.js)

**Q-08**
- **Beslut/åtgärd:** Stängd 2026-12-09 enligt överenskommen fail-closed lösning för OFF-07. Publicerad version kontrolleras före och efter nedladdning vid reparation och cachemiss; mismatch kräver uppdatering och en misslyckad kontroll stoppar hämtningen.
- **Evidens:** [Service worker](sw.js), [PWA-tester](tests/pwa.spec.js). Den riktade Chromium-körningen av hela PWA-filen gav 11 godkända tester.
- **Kvarvarande förutsättning:** Filinnehåll hashverifieras inte; hela releasen måste publiceras tillsammans. Versionskontrollerna kan inte ensamma utesluta alla driftsättningsrace.


## Hur urvalet motiveras av historiken

Historiken används för att välja regressionsfall, inte som bevis för att ett test passerar. För commits utan beskrivande titel görs ingen funktionstolkning enbart utifrån commitmeddelandet.

**`bd3f106`, `53e12f8` samt sessionens RWY-formatproblem**
- **Risk som ska hållas under test:** Ledande nollor/numeriska typer, strikt men korrekt datakontrakt, inget återinfört källhashkrav
- **Koppling:** APT-08–12

**`7d723e7`, `cdf6a3f`**
- **Risk som ska hållas under test:** Versionerad assetlista och atomiska installationer, användbar gammal release vid fel
- **Koppling:** OFF-01/04/06/07

**`2c95d5d`**
- **Risk som ska hållas under test:** Fel utvecklingsidentifiering och utebliven C56X-landningsuppdatering efter flygplatsbyte
- **Koppling:** OFF-08, APT-07

**`4d37d37`**
- **Risk som ska hållas under test:** OEI-varning kvar från gammal bana och övergående tom registrering
- **Koppling:** APT-06, INIT-04

**`7e0f97e`, `5965021`**
- **Risk som ska hållas under test:** Delad METAR-parsning, enhetsblandning, återställning och svar i fel ordning
- **Koppling:** METAR-01–09, INIT-05

**`36f29c7`**
- **Risk som ska hållas under test:** Moduluppdelning/delegerade actions tappar handlers eller offline-importer
- **Koppling:** UIREQ-06, OFF-01

**`9c731dc`, `41f310f`**
- **Risk som ska hållas under test:** Missvisande coverage och plattformsberoende filformat
- **Koppling:** QA-03/04

**`725dc72`, `6173774`, `8ed7035`**
- **Risk som ska hållas under test:** Tester läser före reload eller blockeras av update-dialog
- **Koppling:** OFF-05, QA-02; synkronisering ska följa observerat tillstånd


## Referens- och toleransregler för kommande tester

1. Ett förväntat numeriskt resultat ska ange källa och metod. Anropa inte produktionsfunktionen för att skapa dess eget facit. Appbaslinjer märks alltid regression, aldrig oberoende AFM-validering.
2. Exakta tabellpunkter använder referensens publicerade enhet och precision. De befintliga AFM-punkterna jämför exakt; ändra inte till en större tolerans för att dölja ett fel.
3. För interpolation: lagra ingående tabellpunkter, handräknad metod och beslutad absolut/relativ tolerans. Toleransen ska motiveras av tabellprecision och numerik, inte väljas efter observerad differens.
4. Skilj algoritmresultat från visning. Testa både oavrundat gränsbeslut och avsedd avrundad sträng. Jämför inte två avrundade UI-värden som ersättning för gränstest.
5. Flygplatsers struktur och formatering valideras automatiskt; sakriktighet behöver separat källgranskning. En godkänd JSON-parser bevisar inte korrekta banlängder eller OEI-data.
6. Testdata ska vara små och avsiktliga för gränser, fel och kombinationer. Använd syntetiska custom-rader för extrema värden så att verkliga airport-data inte behöver ändras.

## Föreslagen teststrategi och genomförandeordning

Behåll ett fåtal hela användarresor per typ och de särskilda PWA-livscykelfallen. Lägg nya rena gräns-, parser-, interpolations- och formatfall i Node när befintlig kod kan laddas där utan appändring. Behåll motor-/DOM-/workbookkopplingar som integrationstester. Att ett test kör i browser gör det inte automatiskt till ett end-to-end-test.

**1**
- **Föreslagen leverans:** Avgör Q-02/05 och komplettera C56-14/15, APT-09/10 samt METAR-05.
- **Varför:** Felaktigt facit, högsta tillåtna massa, formatförlust och tidsgränser har hög konsekvens och tydliga identifierade luckor.

**2**
- **Föreslagen leverans:** Oberoende referenser för BE20/B190 och C56X-farter, climb, begränsningsmassa och interpolation; C56-03–06/10–13.
- **Varför:** Många nuvarande tester bevisar samband eller regressionsstabilitet, inte numerisk korrekthet mot källa.

**3**
- **Föreslagen leverans:** SAVE-07, APT-07, felåterställning och isolering mellan typ/fas; fullständigare unknown-kort.
- **Varför:** Täcker övergångar där rätt data annars kan visas för fel kontext.

**4**
- **Föreslagen leverans:** Fysisk iPad enligt OFF-09/UIREQ-09 och guidefrågor.
- **Varför:** Emulering verifierar inte installerad iOS-PWA, native kontroller eller faktisk lagringslivscykel.

**5**
- **Föreslagen leverans:** Stabil krav-ID-märkning och rapportkoppling.
- **Varför:** Gör ändringspåverkan och kvarvarande luckor synliga utan att duplicera assertions.


Detta är ett urvalsförslag, inte en beslutad releasegrind. Fullt kartesisk kombination av alla UI-fält behövs inte: välj ekvivalensklasser, gränsvärden och riskstyrda par/kombinationer, och behåll uttömmande små sanningstabeller för gränslogik. Ta inte bort ett browserfall bara för att en del av det också täcks av Node.

## Körstatus, rapportering och förvaltning

Matrisen är en versionshanterad hjälpfil. Playwright genererar inte automatiskt en kravrapport från den. Befintliga rapporter beskrivs i [TESTING.md](TESTING.md): browser HTML/JSON/JUnit i `playwright-report/` och `test-results/`, Node JSON/JUnit i `test-results-node/`, AFM-bilagor samt separat Chromium-coverage. Kodtäckning mäter exekvering, inte kravuppfyllelse, och omfattar inte Node eller alla datakällor.

Körstatus ska registreras separat för varje krav/test/projekt: **Ej kört, Pass, Fail, Blockerat, Skippat**. För delvis täckta krav får ett grönt test inte automatiskt ge grönt krav. Exempel på en ännu tom körningsrad:

**CALC-02**
- **Test-ID/projekt:** LIMIT-02 / node
- **Commit + arbetskopiediff:** Fylls vid körning
- **App/datareferens:** Fylls vid körning
- **Körning/miljö:** Run-id + Node/OS
- **Resultat:** Ej kört i denna dokumentuppgift
- **Bevis/avvikelse:** Rapportlänk fylls vid körning
- **Granskare:** Ej utsedd


Vid den föregående teständringsuppgiften rapporterades 21 passerade Node-fall och 28 passerade Chromium-fall i två ändrade browserfiler. Motsvarande WebKit-start blockerades lokalt av `spawn UNKNOWN`. Det är historisk, begränsad körinformation och ingen helsvits- eller releaseverifiering för denna matris. Hämta aktuellt CI-resultat innan en releasebedömning görs.

Vid ändring: identifiera berörda krav via källfil/funktion, uppdatera testkoppling och källa i samma review, behåll krav-ID, dokumentera ändrad referens separat och länka relevant körbevis. Föreslagna ägarroller: produkt-/operativ kravägare för guide/AFM, utvecklare för implementation/test, oberoende sakgranskare för referensvärden. Ingen person eller godkännandestatus är tilldelad här.

## Befintlig testkatalog

Katalogen nedan återger testdeklarationer i den granskade arbetskopian. `${...}` betyder parametriserad titel; löpnummer avser deklarationen, inte antal körningar. De numrerade referenserna ovan är kopplingar till dessa deklarationer, inte nya tester. `LIMIT-04` omfattar exempelvis flera vindfall.


### INIT – [initialization-and-limits.spec.js](tests/initialization-and-limits.spec.js)

**INIT-01**
- **Exakt deklarerad titel:** performance stays hidden until the workbook and visible inputs are synchronized
- **Krav som hänvisar hit:** INIT-01

**INIT-02**
- **Exakt deklarerad titel:** version.js is the single release marker and does not block calculator startup
- **Krav som hänvisar hit:** APT-12, OFF-04

**INIT-03**
- **Exakt deklarerad titel:** ${registration}: untouched startup has a consistent engine and visible inputs
- **Krav som hänvisar hit:** INIT-02, INIT-07

**INIT-04**
- **Exakt deklarerad titel:** ${registration}: saved inputs restore to the selected engine
- **Krav som hänvisar hit:** INIT-05, SAVE-04

**INIT-05**
- **Exakt deklarerad titel:** precision decisions and displayed rounding agree at runway limits
- **Krav som hänvisar hit:** CALC-03

**INIT-06**
- **Exakt deklarerad titel:** ${registration}: wind cards compare exact values and show rounded values
- **Krav som hänvisar hit:** CALC-04

**INIT-07**
- **Exakt deklarerad titel:** C56X compares actual takeoff and landing distances before rounding their display
- **Krav som hänvisar hit:** CALC-03, UIREQ-01


### FLOW – [browser-flows.spec.js](tests/browser-flows.spec.js)

**FLOW-01**
- **Exakt deklarerad titel:** UI actions are externalized and delegated without inline event handlers
- **Krav som hänvisar hit:** UIREQ-06

**FLOW-02**
- **Exakt deklarerad titel:** takeoff runway availability checks restore serialized workbook input cells
- **Krav som hänvisar hit:** C56-15, APT-05

**FLOW-03**
- **Exakt deklarerad titel:** ${aircraft.model}: startup, takeoff/landing calculation and runway limits
- **Krav som hänvisar hit:** INIT-07, CALC-09, CALC-10, CALC-12, C56-13, UIREQ-01, UIREQ-03

**FLOW-04**
- **Exakt deklarerad titel:** ${aircraft.model}: workbook calculations cover mass, wind, flaps, anti-ice and all RCC values
- **Krav som hänvisar hit:** CALC-07, CALC-09

**FLOW-05**
- **Exakt deklarerad titel:** ${aircraft.model}: short custom runway flags takeoff and landing exceedances
- **Krav som hänvisar hit:** CALC-12, UIREQ-01

**FLOW-06**
- **Exakt deklarerad titel:** BE20 takeoff and landing inputs and selected airport persist through reload
- **Krav som hänvisar hit:** INIT-05, SAVE-04

**FLOW-07**
- **Exakt deklarerad titel:** BE20 to B190 and C56X model changes require confirmation and load the selected model
- **Krav som hänvisar hit:** INIT-03

**FLOW-08**
- **Exakt deklarerad titel:** custom airports can be created, selected, reused after reload, edited and deleted
- **Krav som hänvisar hit:** SAVE-01, SAVE-02, SAVE-07

**FLOW-09**
- **Exakt deklarerad titel:** missing and invalid fields stay recoverable without unhandled browser errors
- **Krav som hänvisar hit:** INIT-08, INIT-09, CALC-11, APT-01


### CAL – [calculations.spec.js](tests/calculations.spec.js)

**CAL-01**
- **Exakt deklarerad titel:** C56X landing calculations match manually verified Figure 4-44 cells
- **Krav som hänvisar hit:** C56-08

**CAL-02**
- **Exakt deklarerad titel:** C56X algorithm outputs match the approved app-update regression baseline
- **Krav som hänvisar hit:** CALC-10, C56-04

**CAL-03**
- **Exakt deklarerad titel:** C56X takeoff matrix covers wind, weight, flaps, anti-ice, RCC, slope and fluid
- **Krav som hänvisar hit:** C56-01, C56-02, C56-03

**CAL-04**
- **Exakt deklarerad titel:** C56X takeoff distance reacts consistently to mass, headwind, tailwind, RCC and runway slope
- **Krav som hänvisar hit:** CALC-05, C56-01, C56-02

**CAL-05**
- **Exakt deklarerad titel:** C56X landing matrix covers wind, weight, RCC, anti-ice, reversers and runway slope
- **Krav som hänvisar hit:** C56-09, C56-11, C56-12

**CAL-06**
- **Exakt deklarerad titel:** C56X landing factors, wind, mass and runway-limit boundaries are internally consistent
- **Krav som hänvisar hit:** CALC-05, C56-09, C56-10, C56-11

**CAL-07**
- **Exakt deklarerad titel:** runway-limit comparison passes at equality and fails just above the limit
- **Krav som hänvisar hit:** CALC-02

**CAL-08**
- **Exakt deklarerad titel:** C56X calculations reject invalid wind, setup, weather and AFM-out-of-range cases
- **Krav som hänvisar hit:** CALC-11, C56-11


### AFM – [afm-landing.spec.js](tests/afm-landing.spec.js)

**AFM-01**
- **Exakt deklarerad titel:** AFM Figure 4-44: 12 exact table points with a comparison report
- **Krav som hänvisar hit:** C56-07

**AFM-02**
- **Exakt deklarerad titel:** AFM Figure 4-44: visible landing inputs and outputs with screenshots
- **Krav som hänvisar hit:** CALC-05, C56-07, APT-07

### AFM scenario battery – [afm-performance-battery.spec.js](tests/afm-performance-battery.spec.js)

**AFM-03**
- **Exakt deklarerad titel:** SE-LTL / SE-KVL / SE-MJU / SE-MHU / SE-RIJ: AFM scenario matrix matches the hard-coded engine baseline
- **Krav som hänvisar hit:** CALC-05, CALC-07, CALC-08, CALC-09, C56-01, C56-02, C56-09, C56-11, C56-12
- **Avgränsning:** De tre BE20-arbetsböckerna provas separat; B190-arbetsboken delas av SE-MHU och SE-MJV och provas en gång med SE-MHU. Registreringarnas initiering provas separat. Start- och landningsmassa varieras även separat. Hög/låg temperatur respektive högt/lågt QNH provas på varje specificerad höjd, inte som en full kartesisk produkt. Resultat jämförs med hårdkodad engine-baslinje. C56X jämför råa distanser före RCC/faktor separat från faktorerad distans. Baslinjen är inte oberoende AFM-transkription.


### UI – [ui-feature-coverage.spec.js](tests/ui-feature-coverage.spec.js)

**UI-01**
- **Exakt deklarerad titel:** workbook formula conversion preserves supported formulas and cached unsupported formulas
- **Krav som hänvisar hit:** CALC-06

**UI-02**
- **Exakt deklarerad titel:** settings, guide navigation, update notice and ForeFlight link work
- **Krav som hänvisar hit:** UIREQ-06, UIREQ-07, UIREQ-10

**UI-03**
- **Exakt deklarerad titel:** ICAO autocomplete supports keyboard selection and runway intersections update the selected record
- **Krav som hänvisar hit:** APT-01, APT-02, APT-07

**UI-04**
- **Exakt deklarerad titel:** METAR runway suggestion can be applied to takeoff and landing
- **Krav som hänvisar hit:** APT-04, METAR-11

**UI-05**
- **Exakt deklarerad titel:** custom-airport validation rejects invalid form values and duplicate runways update in place
- **Krav som hänvisar hit:** SAVE-01, SAVE-02, SAVE-03

**UI-06**
- **Exakt deklarerad titel:** runway status cards, climb and wind cards, and chart markers render their states
- **Krav som hänvisar hit:** CALC-02, CALC-04, CALC-12, C56-05, APT-04, UIREQ-01, UIREQ-02, UIREQ-05

**UI-07**
- **Exakt deklarerad titel:** an unsupported registration gives a recoverable error without switching engines
- **Krav som hänvisar hit:** INIT-04

**UI-08**
- **Exakt deklarerad titel:** ${item.registration}: landing mass warning follows its design limit
- **Krav som hänvisar hit:** UIREQ-04

**UI-09**
- **Exakt deklarerad titel:** ${item.registration}: supported setup and representative inputs persist across reload
- **Krav som hänvisar hit:** INIT-05, INIT-07, CALC-08, C56-02, SAVE-04


### MET – [metar.spec.js](tests/metar.spec.js)

**MET-01**
- **Exakt deklarerad titel:** MPS METAR leaves takeoff and landing weather fields unchanged
- **Krav som hänvisar hit:** METAR-02

**MET-02**
- **Exakt deklarerad titel:** KT METAR continues to fill available takeoff and landing weather fields
- **Krav som hänvisar hit:** METAR-01, METAR-07

**MET-03**
- **Exakt deklarerad titel:** shared METAR parser normalizes wind once and keeps MPS out of calculator values
- **Krav som hänvisar hit:** CALC-05, METAR-01, METAR-02, METAR-03

**MET-04**
- **Exakt deklarerad titel:** METAR validation rejects station mismatch, stale observations and invalid timestamps
- **Krav som hänvisar hit:** METAR-04, METAR-05

**MET-05**
- **Exakt deklarerad titel:** runway suggestions handle variable, calm, pure crosswind and reciprocal runway wind
- **Krav som hänvisar hit:** METAR-03, METAR-10

**MET-06**
- **Exakt deklarerad titel:** an invalid fetched METAR leaves manually entered weather unchanged
- **Krav som hänvisar hit:** METAR-04, METAR-07, METAR-09


### DSCH – [dispatch-schedule.spec.js](tests/dispatch-schedule.spec.js)

**DSCH-01**
- **Exakt deklarerad titel:** unverified Dispatch restores a selected runway and intersection after reload
- **Krav som hänvisar hit:** DSP-01, SAVE-04


### DFLW – [dispatch.spec.js](tests/dispatch.spec.js)

**DFLW-01**
- **Exakt deklarerad titel:** Dispatch rejects a METAR missing any required weather field
- **Krav som hänvisar hit:** DSP-05


### NEXT – [next-leg.spec.js](tests/next-leg.spec.js)

**NEXT-01**
- **Exakt deklarerad titel:** start next leg clears Dispatch without changing flight pages for ${registration}
- **Krav som hänvisar hit:** LEG-01


### REG – [recent-code-regressions.spec.js](tests/recent-code-regressions.spec.js)

**REG-01**
- **Exakt deklarerad titel:** Live Server detection is limited to its development port
- **Krav som hänvisar hit:** OFF-08

**REG-02**
- **Exakt deklarerad titel:** METAR display color follows observation age after render
- **Krav som hänvisar hit:** METAR-06

**REG-03**
- **Exakt deklarerad titel:** transient empty registration restores the saved supported aircraft
- **Krav som hänvisar hit:** INIT-04

**REG-04**
- **Exakt deklarerad titel:** ${registration}: OEI warning follows the selected takeoff runway and clears with the selection
- **Krav som hänvisar hit:** APT-06


### STRESS – [stress.spec.js](tests/stress.spec.js)

**STRESS-01**
- **Exakt deklarerad titel:** malformed saved inputs and METAR do not prevent startup or later input
- **Krav som hänvisar hit:** SAVE-05, METAR-09

**STRESS-02**
- **Exakt deklarerad titel:** rapid tab changes and malformed/extreme numeric input leave the calculator responsive
- **Krav som hänvisar hit:** INIT-09

**STRESS-03**
- **Exakt deklarerad titel:** a corrupt workbook shows a recoverable initialization error and reload succeeds
- **Krav som hänvisar hit:** INIT-06

**STRESS-04**
- **Exakt deklarerad titel:** a late METAR response for the previous airport is ignored
- **Krav som hänvisar hit:** METAR-08

**STRESS-05**
- **Exakt deklarerad titel:** negative wind speeds are rejected on both tabs without changing calculator inputs
- **Krav som hänvisar hit:** INIT-08


### PWA – [pwa.spec.js](tests/pwa.spec.js)

**PWA-01**
- **Exakt deklarerad titel:** offline asset installation downloads the complete current release
- **Krav som hänvisar hit:** OFF-01

**PWA-02**
- **Exakt deklarerad titel:** failed workbook download reports failure, enables retry and recovers after reconnecting
- **Krav som hänvisar hit:** OFF-02, OFF-10

**PWA-03**
- **Exakt deklarerad titel:** installed app starts offline and reconnects for update checks
- **Krav som hänvisar hit:** OFF-01, OFF-03

**PWA-04**
- **Exakt deklarerad titel:** service worker update can be detected, installed and activated
- **Krav som hänvisar hit:** OFF-04

**PWA-05**
- **Exakt deklarerad titel:** version.js selects a new cache while the old app shell remains active until update
- **Krav som hänvisar hit:** APT-12, OFF-04

**PWA-06**
- **Exakt deklarerad titel:** a forced update moves other open tabs to the same versioned release
- **Krav som hänvisar hit:** OFF-05

**PWA-07**
- **Exakt deklarerad titel:** a failed update retains the previously usable offline snapshot
- **Krav som hänvisar hit:** OFF-06, OFF-10

**PWA-08**
- **Exakt deklarerad titel:** offline repair downloads a missing file into the selected release cache
- **Krav som hänvisar hit:** OFF-07, OFF-10

**PWA-09**
- **Exakt deklarerad titel:** a missing cached file can be repaired from the current server release
- **Krav som hänvisar hit:** OFF-07


### IPAD – [ipad-mini.spec.js](tests/ipad-mini.spec.js)

**IPAD-01**
- **Exakt deklarerad titel:** ${registration}: iPad mini A17 Pro portrait touch and layout
- **Krav som hänvisar hit:** UIREQ-08


### LIMIT – [performance-limits.spec.js](tests/node/performance-limits.spec.js)

**LIMIT-01**
- **Exakt deklarerad titel:** missing, non-finite and workbook error values cannot become valid numbers
- **Krav som hänvisar hit:** INIT-08, CALC-01

**LIMIT-02**
- **Exakt deklarerad titel:** distance ${distance} against limit 100 uses full precision
- **Krav som hänvisar hit:** CALC-02

**LIMIT-03**
- **Exakt deklarerad titel:** missing actual distance or available distance produces an unknown decision
- **Krav som hänvisar hit:** CALC-02

**LIMIT-04**
- **Exakt deklarerad titel:** wind status: ${label}
- **Krav som hänvisar hit:** CALC-04


### DATA – [airport-data-validation.spec.js](tests/node/airport-data-validation.spec.js)

**DATA-01**
- **Exakt deklarerad titel:** airports.json is valid and every runway follows the airport data standard
- **Krav som hänvisar hit:** APT-03, APT-08, APT-11


### SRC – [source-integrity.spec.js](tests/node/source-integrity.spec.js)

**SRC-01**
- **Exakt deklarerad titel:** offline asset checkout attributes preserve identical bytes across platforms
- **Krav som hänvisar hit:** APT-12, QA-04

**SRC-02**
- **Exakt deklarerad titel:** app modules and their imports are included in the offline asset list
- **Krav som hänvisar hit:** APT-12, OFF-01, QA-04


### ACTION – [ui-contract.spec.js](tests/ui-contract.spec.js)

**ACTION-01**
- **Exakt deklarerad titel:** all declared UI action names resolve to registered handlers
- **Krav som hänvisar hit:** UIREQ-06

**ACTION-02**
- **Exakt deklarerad titel:** flight weather inputs expose accessible names and units in both phases
- **Krav som hänvisar hit:** UIREQ-09; kontrollerar endast de fyra väderfälten per fas.


### COV – [coverage-report.spec.js](tests/node/coverage-report.spec.js)

**COV-01**
- **Exakt deklarerad titel:** coverage scope includes new app modules and excludes other origins and data
- **Krav som hänvisar hit:** QA-03

**COV-02**
- **Exakt deklarerad titel:** unloaded files report zero coverage and separate observations merge
- **Krav som hänvisar hit:** QA-03


## Scoped review update — PR #52 (2026-12-16)

Reviewed head `58a77dcf325d5414c3ddab48eb9dbbb9dc4e31d3` against base `d77179ae3378b938b671e144d08cbac7ce9005df`; full-suite report: [FULL-SUITE-REVIEW-PR-52-2026-12-16.md](reports/FULL-SUITE-REVIEW-PR-52-2026-12-16.md).

- Weather-related PR coverage was inspected against existing tests and issues #24, #26, #31–#34, #36, #38, #40, #42, #43 and #44. This is a scoped evidence update, not a re-verification of all 110 historical rows or a claim that every transition is covered.
- #24 TAF-source transitions now have explicit browser assertions for successful fresh-METAR clearing and airport-change clearing, in addition to the existing transfer/provenance retention and manual-edit behavior. Existing issue #24 remains open; no duplicate issue was filed.
- Issue #43 was reproduced by the browser regression for missing wind direction, wind speed, OAT and QNH across BE20, B190 and C56X. At the reviewed head, the workbook scan did not require a direction for calm wind; a later fix aligns it with shared input validation. The card reports required data missing instead of a passing mass. No duplicate issue was filed.
- The prior wind-direction review comment remains resolved; keystroke-level coverage confirms results recover when a partially typed invalid negative direction restores the previous value.
- Manual HF path used the in-app User Guide sequence (Dispatch → verify → Take-off/Landing) at the local app. Manual weather scenario passed the visible workflow; this is not physical iPad/PWA or live-provider verification.
- Validation on the implementation working tree: catalog sync/check (308 test cases), static checks and Node (58/58) passed; all 247 Chromium browser cases displayed as passing, but local Playwright teardown stalled before final summary. GitHub Actions on the prior PR head passed; checks for the implementation commit are pending. Full execution details and boundaries are in the report.


