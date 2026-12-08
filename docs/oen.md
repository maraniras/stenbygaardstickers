# Emils ø (idé, ikke påbegyndt)

Et rigtigt spil inde i appen: hver bruger har sin egen ø, som vokser over tid. Inspireret af genren
"bygge/farme" (Hay Day-agtigt) med lidt venskabelig rivalisering, men **ingen rigtige angreb**.
Status: idéfase, ingen kode skrevet.

## Besluttet

1. **Egen valuta/ressourcer** – øen bruger ikke bananer direkte. Evt. en kontrolleret kobling senere
   (fx sælge varer for bananer med et dagligt loft), så øen ikke skaber inflation i bananøkonomien
   eller på Bananbørsen.
2. **Tidsrytme som Hay Day** – i starten tager ting kort tid (sekunder/få minutter), og ventetiden
   vokser langsomt med nye bygninger og niveauer. Ingen straf for at være væk: færdige ting venter bare.
3. **Føles som et rigtigt spil** – når man åbner øen, går den i fuldskærm og landscape. Resten af
   appen (bundnavigation, header) er skjult. Man kommer kun ud igen via en tydelig **Afslut**-knap.

## Hvorfor ikke Evony-stil angreb

- Kun ca. 10–20 spillere: de mest aktive ville hurtigt dominere dem, der spiller mindst.
- Folk der er væk en uge, kommer hjem til en ødelagt ø og stopper.
- Appen handler om fællesskab og grin; tab af ressourcer giver sure miner.

## Kerneløkke

- **Ressourcer** høstes på timere: fx bananpalmer, kokosnødder, lim, papir.
- **Produktion** i bygninger: limfabrik, stickertrykkeri, bageri osv. Råvarer → varer.
- **Ordrer** (som en ordretavle): lever varer for ø-valuta og XP.
- **Ø-niveau** låser nye bygninger, felter og dekorationer op.
- **Udvid øen** ved at rydde krat/sten og købe nye felter.

## Kobling til resten af appen

- **Minispil som bygninger** på øen (fx Wordle = bibliotek, hjulet = tivoli, Bananditten = casino på
  strandpromenaden). Det er genveje ind til de eksisterende spil, ikke kopier.
- **Ekspeditioner fra havnen** til lande, hvor der faktisk sidder stickers. Lande man selv har
  sat stickers op i, giver bedre udbytte eller sjældne souvenirs.
- **Souvenir-dekorationer** fra rejserne (fx mini-Colosseum fra Rom, norsk fyrtårn), så øen bliver
  et visuelt album over gruppens rejser.
- Nye badges (næste ledige x-numre i `docs/badges.md`) og evt. push "Din høst er klar".

## Multiplayer uden tab

- **Besøg** andres øer og hjælp (vande, reparere) for en lille belønning til begge.
- **Handel** via havnen/en markedstavle: sæt varer til salg, andre kan købe.
- **Stickerdrilleri** i stedet for angreb: sejl over og klistr en Emil-sticker på en andens fyrtårn.
  Det koster dem intet, den bliver hængende til de fjerner den, og de får en push
  ("😱 Mikkel har klistret dit fyrtårn til"). Evt. begrænset til én pr. dag.
- **Fællesprojekter**: hele gruppen leverer varer til fx en bro mellem øerne eller en kæmpe
  Emil-statue. Når den er færdig, får alle en belønning/badge.

## Fuldskærm + landscape (teknisk note)

Mulighederne er forskellige på Android og iPhone:

- **Android/Chrome**: `element.requestFullscreen()` efterfulgt af
  `screen.orientation.lock('landscape')` virker (lås kræver fuldskærm). Kræver et tryk fra brugeren,
  fx på "Spil"-knappen.
- **iPhone/Safari og installeret PWA på iOS**: hverken element-fuldskærm eller orientationslås
  understøttes. **Besluttet løsning: CSS-rotation.** Spillet fylder hele viewporten som et fast lag
  over appen (bundnavigation/header skjules). Er viewporten højere end bred (portrait), roteres hele
  spillet 90° med CSS; er den bredere end høj, vises det normalt. Spillet ser kun på viewportens
  form, ikke på brugerens indstillinger:

  | iOS Rotationslås | Hvad iOS gør | Hvad spillet gør |
  |---|---|---|
  | Slået til | Skærmen bliver i portrait, selv når telefonen vendes | Vi roterer spillet 90°, så det står i landscape |
  | Slået fra | Safari skifter selv til landscape | Vi fjerner rotationen; spillet står rigtigt af sig selv |

  Brugeren ser det samme i begge tilfælde. En ren "Drej telefonen"-skærm blev **fravalgt**, fordi
  den ville låse brugere med Rotationslås slået til ude af spillet.

  Ting at håndtere ved rotationen:
  - Pointer-koordinater (tryk, pan, pinch) skal roteres tilsvarende ét centralt sted i spilmotoren.
  - Safe-area-indsæt bytter sider, når spillet er roteret.
  - Statuslinje og hjem-streg forbliver i portrait (kosmetisk, kan ikke ændres).
  - Ingen tekstfelter inde i spillet; tastaturet ville åbne i portrait. Navne o.l. indtastes uden for.
  - Kort fade ved skift mellem "roteret af os" og "roteret af iOS", så hoppet ikke ses.
  - I Safari-browseren fylder adresselinjen; spillet kan opfordre iPhone-brugere til at installere
    appen (eksisterende `useInstall`-flow), hvor standalone giver mere plads.
- **Manifestets `orientation`** gælder hele appen og bør ikke ændres; resten af appen skal fortsat
  være portrait-venlig.
- **Afslut**: forlader fuldskærm (`document.exitFullscreen()`), låser orientationen op og går
  tilbage til `/spil`. Systemets tilbage-gestus/knap bør også lukke spillet pænt.
- Safe-area (notch) skal respekteres i landscape.

## Øens form og første skitse

- Øen har **form som Emil-stickeren** (profil med skrigende mund). Kystlinjen er trukket direkte ud
  af stickerens alfakanal.
- Hovedets dele er steder: **Hårskoven** (efterårsskov i Emils hårfarver), **Øre-bakken** (vindmølle),
  **Øjesøen** (pupil-ø, øjenbryn af klipper), **Næsefyret**, **Skrigebugten** (bugt formet efter den
  åbne mund i referencebilledet, åben ud mod havet), **Col du Bananier** (besluttet navn, fransk for "bananplante-passet"; ét bjerg inde i Hårskoven,
  formet som en **bananklase**: fem runde, buede, tilspidsede rygge i dæmpet banangul med mørke
  spidser stråler ud fra toppen (en enkelt banan så for mærkelig ud). **Toppen er et fladt, grønt
  plateau ("stilken") med plads til ~2 små bygninger**, fx en kaffebar til cyklister. En **snoet
  cykelvej** går fra byen op ad dalen mellem to bananer til toppen (cykelbjerg-tema),
  omgivet af større skovklædte bakker),
  **Havnen** (ved nakken), Landsbyen og Markerne på kinden.
- Øen er bevidst stor med små ting, så der er god fri plads til fremtidige features.
- Interaktiv 3D-skitse (three.js, selvstændig HTML): `docs/designs/oen/emils-oe-3d.html`.
  **Stil: "en tand mere realistisk"** (valgt 7/12-2026): rigtigt højdeterræn ud fra silhuetten
  (strande der skråner ned i lavvandet hav, bakker bagerst i skoven), fysisk himmel og lys,
  vand med bølgenormaler og refleksioner, bløde træer/buske og dæmpede, naturlige farver.
  Den første legetøjsagtige version er gemt som `emils-oe-3d-legetoej.html`.
  Kilde/byggescript i `docs/designs/oen/kilde/` (`node build.cjs <output.html> template-real.html`).

## Størrelse og udvidelse

- **Besluttet: øen er gjort 1,25× større** end første måling: nu ca. **2.100 felter** (1×1, et lille
  hus = ét felt), ca. 57×57. Hårskoven er ca. 42 % (~890 felter); resten ~1.230.
- **Besluttet: Hårskoven er udvidelsesreserven.** Man starter med et lille ryddet område og låser
  mere jord op ved at rydde skov (Hay Day-agtigt).
- **Byen skal kunne vokse meget, helt til skyskrabere**, både **i højden** (bygninger opgraderes på
  samme grund: hus → rækkehus → etagebyggeri → skyskraber) og **ud til siderne** med nye grunde.
  **Byens centrum ligger på panden** (over Øjesøen, under hårgrænsen), så byen til sidst kan
  vokse ud og fylde hele panden. Stiplede fremtidige grunde vises rundt om centrum.
- **Høje bygninger skal stå bagerst** set fra spilkameraet (mod Hårskoven/nordsiden), så de ikke
  skjuler marker og små ting. Byen vokser altså ind i den ryddede skov. Ellers kræves gennemsigtighed
  af bygninger foran det, man trykker på.
- Gitterstørrelsen skal **låses før 1.0** (gemte positioner kan ikke skaleres om bagefter).
- Nye zoner/øer (ekspeditioner til sticker-lande) i stedet for at gøre hovedøen større senere.

## Kamera: 2.5D når man spiller, 3D-overblik på en knap (besluttet)

- **Spilvisning (standard)**: 3D-grafik med **fast skrå kameravinkel** som Hay Day. Kun flyt (pan)
  og zoom inden for grænser, ingen fri rotation. Gør placering på gitter og præcise tryk nemme.
- **Overblik-knap**: zoomer ud til et frit 3D-overblik over hele øen (som skitsen), hvor man kan
  dreje rundt. Ingen bygning/redigering i denne tilstand; tilbage-knap eller tryk et sted på øen
  flyver kameraet tilbage til spilvisningen (evt. til det sted man trykkede).
- **Tryk-for-at-zoome (prøvet i skitsen)**: i overblikket trykker man på et område (Byen, Col du
  Bananier, Havnen, Næsefyret, Øjesøen, Markerne, Øre-bakken, Skrigebugten, Hårskoven), enten på
  navneskiltet eller direkte på øen. Kameraet flyver ind (ca. 1 sek.) til den faste 2.5D-vinkel over
  netop det område. Her kan man kun panorere inden for områdets radius og zoome i et begrænset
  interval; kameraet følger terrænhøjden. Skyggerne bliver skarpere, fordi skyggekameraet strammes
  ind om området. Først her vises de ekstra detaljer, så grafikken kan være rigere uden at koste
  i overblikket:
  - Byen: springvand, gadelamper, bænke, plantekummer, markedsboder, parkerede biler og gående folk.
  - Col du Bananier: café på toppen med terrasse og gule parasoller, cykelstativ, klassisk
    COL DU BANANIER-skilt, kilometersten og tre cyklister, der kører op ad serpentinvejen.
  - "← Overblik" (eller Escape) flyver tilbage til den gemte overbliksvinkel.
  - Hvert område kan have sin egen vinkel og afstand (bjerget ses mere oppefra end byen).
- **Bølger mod ansigtet (prøvet i skitsen)**: dønninger kommer ind fra sydøst og ruller skumstriber ind mod Næsefyret og Skrigebugten. Laves i én billig shader oven på vandet: en lille tekstur med afstand til kysten (kun åbent hav, ikke søer) og en retningsvægt, plus støj der bryder bølgetoppene op. Ingen ekstra 3D-objekter, så det koster næsten intet på telefoner.
- Samme visning kan bruges, når man besøger venners øer.

## Tåreåen og broen til fyret (besluttet, prøvet i skitsen)

- **Tåreåen**: Øjesøen løber over i en smal, snoet å ned ad kinden og ud i Skrigebugten (en tåre fra øjet ned i
  den skrigende mund). Sammen med en stenspærring mellem søen og østkysten afskærer den Næsefyret.
  Fyret kan ses fra start, men nås først, når man har bygget **broen over Tåreåen** (et tidligt mål,
  fx level 6 + planker og sten). Indtil da står der en byggeplads med skilt ved vejen. Broen åbner
  for fiskerbåde, handel over havet og evt. fyrfest. Åen giver vanding af Markerne og plads til en
  vandmølle.
- **Ingen flod i Hårskoven**: en Bananflod blev prøvet i skitsen, men fravalgt (brugeren var ikke fan). Hårskoven åbnes kun ved at rydde skov.
- Rækkefølge: by, marker og havn → bro til fyret → ryd Hårskoven gradvist.

## Kyst og underlag (prøvet i skitsen)

- **Havnen** ligger på vestkysten lidt nord for midten, tæt på Hårskoven (godt til et senere savværk/tømmerhandel).
- **Stranden**: bred sandstrand langs sydvestkysten fra Havnen ned til Skrigebugten, uden buske på sandet, med palmer, parasoller, håndklæder og et livredder-tårn. Kan blive et hyggeområde (strandbar, is-kiosk, badebro).
- **Græsset** er varieret: frodige og tørre/engagtige partier, kløverpletter, græstotter, slidte pletter og små klynger af vilde blomster, så den store slette ikke er ensfarvet.
- Hvis 3D bliver for tungt på ældre telefoner, kan modellerne senere renderes til 2D-sprites.

## Grafik og teknik (forslag)

- Ø på et gitter, tegnet i **WebGL** (three.js som i skitsen) i stedet for DOM, så det
  føles som et spil: pan/zoom med fingre, animationer, partikler.
- Lazy-loades som egen rute, så resten af appen ikke bliver tungere.
- Artwork: genereret, sammenhængende stil (samme 3D-lignende stil som badges) – start med få
  bygninger og byg biblioteket op.
- **Serveren er sandheden**: ø-tilstand pr. bruger gemmes med samme CAS-mønster som tegnebogen;
  timere valideres på serveren ud fra tidsstempler (klienten kan ikke snyde med uret).
- Lyd evt. med samme Web Audio-tilgang som casinospillene.

## Forslag til MVP

1. Fuldskærm/landscape-skal med Afslut-knap.
2. Én lille ø med 3–4 bygninger/marker, høst og produktion med korte timere.
3. Ordretavle + ø-valuta + ø-niveau.
4. Besøg andres øer (kun se + hjælpe).

Senere: handel, ekspeditioner/souvenirs, stickerdrilleri, fællesprojekter, minispil-bygninger,
badges og push.

## Åbne spørgsmål

- Navn på spillet og på ø-valutaen.
- Hvilke ressourcer/varer giver mening i Stenbygaard-universet?
- Skal ø-valuta kunne veksles til bananer, og i så fald med hvilket loft?
- Hvor ofte må man drille hinanden?

## Grafik uden at tabe ydelse (prøvet i skitsen)

Mål: pænere grafik, men samme ydelse på telefoner. Det meste beregnes én gang, når øen bygges.

1. **Skarp jord**: små gentagne detaljeteksturer (græs, sand, jord) blandes efter et splat-kort.
   Detaljen toner ud på afstand, så overblikket ikke flimrer. Bjerget er bevidst glat (bananskræl).
2. **Bagte skygger**: bløde kontaktskygger under træer, huse, sten og rekvisitter samt mørkere
   lavninger males ind i jordteksturen én gang. Rigtige skygger bruges stadig tæt på.
3. **Vind**: træer, buske, palmeblade og græsstrå svajer i vertex-shaderen (næsten gratis).
4. **Lys og farver**: varmere sol, blåligt himmellys i skyggerne, blødere dis og en svag vignet (CSS).
5. **Kun i zoom**: græstotter (opadvendte normaler, så de lyses som jorden) og småsten på stier og
   strand bygges først, når man flyver ind i et område, og gemmes til næste gang.
6. **Pænere modeller**: kroner med mørk bund og lys top (vertexfarver); huse med sokkel, udhæng,
   rygning, sprossede vinduer, sålbænke, blomsterkasser, dørtrin og skorstenshætte. Rigtige modeller
   bør senere laves i Blender (glTF, komprimeret) og instanses.

**Ydelse**: statiske ting slås sammen til én mesh pr. materiale. Skitsen har derfor færre tegnekald
end før (overblik 299 mod 309, Byen 211 mod 220), og trekantantallet er næsten uændret. Målt
frametid på udviklings-pc'en svinger inden for samme niveau. Det skal stadig testes på en ældre
telefon, og der bør komme automatisk kvalitetsnedskalering.

## Bygninger i opgraderingstrin: Café Bananier (prøvet i skitsen)

Caféen på Col du Bananier er første eksempel på en bygning, der opgraderes i tre trin. Panelet "Café Bananier" vises, når man er zoomet ind på Col'en. Hvert trin flyver kameraet tæt på.

1. **Kaffevognen**: afrundet vogn med luge, espressomaskine, stribet klap, hjul og trækstang, "KAFFE & KAGE"-skilt, kridttavle, to borde og cykelstativ.
2. **Caféen**: træhus i bananfarvede klinkbrædder på stensokkel med tegltag, rygning og skorsten. Har sprossevinduer med skodder og blomsterkasser, glasdør med lampe, markise, "CAFÉ BANANIER"-skilt i gavlen og terrasse med parasoller og lyskæder.
3. **Bananier-lodgen**: stenstue med glasveranda og bræddeetage ovenpå, tagterrasse med vimpler, panoramadæk på stolper ud over kanten med kikkert og bananflag. Har også cykelværksted, lygtepæle og flere gæster.

### Teknik

- Alt er bygget i kode uden modelfiler.
- Brædder, sten og tegl er tegnede canvas-teksturer med normal maps (Sobel), så de får relief i lyset.
- UV'er følger verdensmål, så teksturtætheden er ens på alle størrelser.
- Bygningen er modulær med genbrugelige dele: `win`, `door`, `gableRoof`, `table`, `lights`, `signBoard` og `bikesAt`. Nye bygninger kan samles af de samme dele.
- Hvert trin flettes per materiale, og kun det aktive trin er synligt. Det giver 49–78 draw calls i Col-zonen.
- Opgraderingen squasher det gamle trin væk, laver en støvsky og lader det nye trin hoppe op med elastisk fjedring. Derudover er der røg fra skorstenen og et flag, der vajer. Reduceret bevægelse skifter trinnet med det samme.
- Småting følger terrænet, så intet svæver ud over plateaukanten.
- Opgraderingerne skal senere koste ø-valuta og måske kræve, at man har bygget andet først. Det er ikke afklaret.

## Opgraderingstrin og tempo: ét år til maks (besluttet 8. december 2026)

**Brugerens mål:** det skal tage cirka ét år at nå maks med alt, hvis man spiller et par gange om dagen hele året. Features til de sene niveauer behøver ikke være klar fra start. De udgives løbende, mens spillerne stadig er langt fra dem.

### Trin pr. type (forslag)

| Type | Synlige trin | Niveauer | Eksempler |
|---|---|---|---|
| Seværdigheder | 3 | 3 | Caféen, Næsefyret, Havnen, Rådhuset |
| Produktion | 3 | 6 (synligt skifte ved 1, 3 og 6) | Bageri, mølle, bananplantage, fiskerbåd |
| Byens huse | 5 | 5 | Hytte → rækkehus → byhus → etageejendom → højhus |
| Lade og silo | 10 | 10–15 | Laden og Siloen på gården |
| Infrastruktur | 1–2 | 1–2 | Broen til fyret, veje, kaj |
| Marker, dyr og pynt | 0 | 0 | Man bygger flere i stedet for at opgradere |

- Ø-niveauet bestemmer, hvor højt hver bygning må opgraderes.
- Tiden vokser for hvert trin: minutter i starten, op til et døgn til sidst. Man straffes ikke for at være væk.
- Det giver cirka 25–35 synlige modeller i alt, bygget i kode som Café Bananier.

### Kurve

- **Maks:** ø-niveau 50.
- **Mål for en normal spiller** (2–3 besøg om dagen à cirka 5 minutter): ø-niveau L nås omkring dag `365 · (L/50)²`.

| Ø-niveau | Cirka dag | Eksempel på oplåsning |
|---|---|---|
| 3 | 1 | Bageri og de første marker |
| 8 | 9 | Broen til fyret |
| 10 | 15 | Ryd Hårskoven |
| 15 | 33 | Caféen trin 2 |
| 20 | 58 | |
| 30 | 131 | Caféen trin 3 |
| 40 | 233 | Højhuse |
| 50 | 365 | Alt i maks |

- Begyndelsen er hurtig, så nye spillere hurtigt får noget at vise frem. Til sidst tager hvert niveau cirka to uger.
- Tempoet styres især af ventetider og lagerplads, ikke af hvor meget man klikker. De mest aktive spillere bør derfor højst være cirka 1,5 gange hurtigere end en normal spiller.
- Balancetal (XP, tider og priser) ligger i serverkonfigurationen, så de kan justeres uden en ny version.
- Serveren logger XP pr. spiller pr. dag, så vi kan se, om kurven holder.
- Nye spillere og spillere, der vender tilbage, får en "udhvilet"-bonus, så de kan indhente de andre uden at nogen bliver straffet.

### Udgivelse i bølger

Hver bølge skal være ude, før de hurtigste spillere (cirka 1,5 gange normalt tempo) når loftet fra den forrige bølge.

| Bølge | Indhold op til ø-niveau | Skal senest være ude | Hurtigste spillere rammer loftet cirka |
|---|---|---|---|
| Lancering | 20 | | dag 39 |
| Bølge 2 | 30 | cirka uge 5 | dag 87 |
| Bølge 3 | 40 | cirka uge 11 | dag 155 |
| Bølge 4 | 50 | cirka uge 20 | |

- Lanceringen behøver kun cirka 40 % af niveauerne, men med en sikker start.
- Et loft må gerne være synligt, fx "Kommer snart: Højhuse (ø-niveau 40)", så folk har noget at se frem til.

Katalog over alle steder, bygninger og funktioner: `docs/oen-steder.md`.
