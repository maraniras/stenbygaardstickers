# Badge-numre

Faste numre, så vi nemt kan tale om en badge ("ret x18"). Nye badges får næste ledige
nummer – numrene flytter sig aldrig, selvom rækkefølgen i appen ændres.
Reglerne og navnene står i `shared/utils/badges.ts` (id i parentes). Ikoner vælges af `app/utils/badgeIcons.ts`: egne 3D-motiver i `public/badges/custom/`, ellers Fluent Emoji 3D i `public/badges/`. De ti klassiske prøvesæt i `docs/designs/legacy-badges-preview*.md` er nu installeret (62 motiver); de ni spil-/valutamotiver er også i brug. De otte Bananjack-motiver er også aktive. Alle 83 badge-numre bruger nu custom design (79 forskellige motiver; jubilarer deler ikon).

## Trin-badges

| Nr. | Badge (id)                               | Trin                                                                                                  |
| --- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| x1  | 🎯 Stickers (`stickers`)                 | Første klister 1 · Klistrelus 5 · Klistrefnat 10 · Sticker-mester 25 · Sticker-legende 50             |
| x2  | 🏙️ Byer (`cities`)                       | Byturist 5 · Bybuster 10 · Storbymenneske 15 · Metropol-mester 20 · Byernes konge 25                  |
| x3  | ✈️ Lande (`countries`)                   | Grænsekrydser 3 · Eventyrer 5 · Globetrotter 10 · Verdensborger 15                                    |
| x4  | 🤝 Makker (`partner`)                    | Makker 2 · Venner 3 · BFF 5 · Dynamisk Duo 10 · Sindssyg ægte venner 15 (+ "med <navn>")              |
| x5  | 🕸️ Netværk (`network`)                   | Social 2 · Netværker 3 · Samlingspunkt 5 · Kendt af alle 10                                           |
| x6  | 🏛️ Hovedstæder (`capitals`)              | Hovedstads-turist 1 · Hovedstadsjæger 3 · Diplomat 5 · Verdensambassadør 10                           |
| x7  | 🌐 Kontinenter (`continents`)            | Interkontinental 2 · Verdensfarer 3 · Jordomrejsende 4 · Kosmopolit 5 · Hele kloden 6                 |
| x8  | 🏰 Europa (`continent-europa`)           | Interrail-turist · Europafarer · Europa-ekspert · Europamester · Europas konge (1/3/5/10/15, ikke DK) |
| x9  | 🦁 Afrika (`continent-afrika`)           | Afrika-turist · Safari · Savannekender · Løvetæmmer · Løvernes konge                                  |
| x10 | 🏯 Asien (`continent-asien`)             | Backpacker · Rickshaw-rytter · Østens eventyrer · Shogun · Dragekejser                                |
| x11 | 🗽 Nordamerika (`continent-nordamerika`) | Amerika-turist · Road trip · American Dream · Cowboy · Mr. President                                  |
| x12 | 🦜 Sydamerika (`continent-sydamerika`)   | Sydamerika-turist · Sambakonge · Gaucho · Amazonas-ekspert · Inka-kongen                              |
| x13 | 🦘 Oceanien (`continent-oceanien`)       | Down Under · Kænguru-ven · Surfer · Krokodillejæger · Kænguru-kongen                                  |
| x53 | 👍 Likes (`likes`)                       | Liket 1 · Populær 5 · Folkets stemme 10 · Influencer 25 · Sindssygt 50 👍 på kommentarer              |

## Enkelt-badges

| Nr. | Badge (id)                        | Krav                                          |
| --- | --------------------------------- | --------------------------------------------- |
| x14 | 🌍 Pioner (`pioneer`)             | Første sticker i et nyt land (point pr. land) |
| x15 | ⏳ Ægte (`original`)              | Med til en af de 5 første stickers            |
| x16 | 🏠 Hjemmebane (`home`)            | En sticker i Danmark                          |
| x17 | 🇩🇰 Rundt i Danmark (`denmark`)    | 5 danske byer                                 |
| x18 | 🏡 En ægte nabo (`neighbour`)     | Sverige, Norge og Tyskland                    |
| x19 | 🌲 Nordisk mester (`nordic`)      | DK, SE, NO, FI og IS                          |
| x20 | 🐻‍❄️ Pisse koldt (`arctic`)         | Nord for polarcirklen                         |
| x21 | 🌏 Fucking varmt (`equator`)      | Syd for ækvator                               |
| x22 | 🛣️ Roadtrip (`roadtrip`)          | 3 byer inden for 2 uger                       |
| x23 | 🧳 Langtur (`longhaul`)           | To stickers over 5.000 km fra hinanden        |
| x24 | 🔄 Comeback (`comeback`)          | Ny sticker efter et halvt års pause           |
| x25 | 🎂 Fødselsdagsfest (`birthday`)   | 27. juli                                      |
| x26 | 👨‍👩‍👧‍👦 Hele banden (`gang`)           | Sat op af 4 eller flere                       |
| x27 | 🔁 Stamkunde (`regular`)          | 2 stickers i samme by                         |
| x28 | 🛫 Langt hjemmefra (`far`)        | Over 1.000 km fra Aalborg                     |
| x29 | 🚀 Ud i verden (`world`)          | Over 5.000 km fra Aalborg                     |
| x30 | 🚂 Grænsehopper (`border`)        | 2 lande inden for 7 dage                      |
| x31 | 👯 Holdspiller (`team`)           | Sammen med andre                              |
| x32 | ⚡ Turbo (`turbo`)                | 2 stickers samme dag                          |
| x33 | 📆 Weekendkriger (`weekend`)      | 5 stickers i weekender                        |
| x34 | 🔥 Stime (`streak`)               | 3 måneder i træk                              |
| x35 | 🌷 Forår (`spring`)               | Marts–maj                                     |
| x36 | ☀️ Sommer (`summer`)              | Juni–august                                   |
| x37 | 🍂 Efterår (`autumn`)             | September–november                            |
| x38 | ❄️ Vinter (`winter`)              | December–februar                              |
| x39 | 🐣 Påske (`paaske`)               | I påsken                                      |
| x40 | 🎃 Halloween (`halloween`)        | 26/10–1/11                                    |
| x41 | 🎄 Jul (`jul`)                    | 20/11–31/12                                   |
| x42 | 🎆 Nytår (`newyear`)              | 31/12 eller 1/1                               |
| x43 | 🎬 Instruktør (`director`)        | En sticker med video                          |
| x44 | 🎥 Filmstjerne (`filmstar`)       | 3 stickers med video                          |
| x66 | 🔴 Er vi live? (`live`)           | 5 stickers med video                          |
| x45 | ✍️ Forfatter (`author`)           | Beskrivelse over 300 tegn                     |
| x46 | 📸 Fotograf (`photographer`)      | 3+ billeder/videoer på én sticker             |
| x47 | 🧲 Magnet (`magnet`)              | 5 stemmer på én sticker                       |
| x48 | 🗼 Tommel-tårn (`stardust`)       | 4,5+ 👍 og flere end 3 stemmer                |
| x49 | 🖐️ Fuld hånd (`fivestar`)         | 5,0 👍 og mindst 3 stemmer                    |
| x50 | 🗳️ Folkets valg (`peoples`)       | 20 stemmer i alt                              |
| x51 | 💬 Første kommentar (`commenter`) | Skriv en kommentar                            |
| x52 | 🏷️ Tagget (`tagged`)              | Bliv tagget                                   |
| x54 | 💥 Hit (`hit`)                    | 5 👍 på én kommentar                          |
| x55 | 📣 Viral (`viral`)                | 10 👍 på én kommentar                         |
| x56 | 🎉 Jubilar #10 (`jubilee-10`)     | Sticker nr. 10                                |
| x57 | 🎉 Jubilar #25 (`jubilee-25`)     | Sticker nr. 25                                |
| x58 | 🎉 Jubilar #50 (`jubilee-50`)     | Sticker nr. 50                                |
| x59 | 🎉 Jubilar #75 (`jubilee-75`)     | Sticker nr. 75                                |
| x60 | 🎉 Jubilar #100 (`jubilee-100`)   | Sticker nr. 100                               |

## Rekorder

| Nr. | Badge (id)                       | Krav                              |
| --- | -------------------------------- | --------------------------------- |
| x61 | 🧭 Længst væk (`farthest`)       | Længst fra Aalborg                |
| x62 | ❄️ Nordligst (`north`)           | Nordligste sticker                |
| x63 | 🌴 Sydligst (`south`)            | Sydligste sticker                 |
| x64 | ⭐ Publikumsfavorit (`favorite`) | Flest 👍 i snit                   |
| x65 | 🏆 Årets Dengse (`year-<år>`)    | Flest stickers i året – én pr. år |

## Bananer og daglige spil

| Nr. | Badge (id)                                        | Krav                                                                                                                             | Bananer pr. trin   |
| --- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| x67 | Et bundt → Bananimperium (`banana-baron`)         | Højeste saldo 1.000/5.000/10.000/25.000/50.000                                                                                   | 50/100/200/400/800 |
| x68 | Rejseleder → Verdensguide (`city-guide`)          | 1/10/30/100/250 rigtige byer; Rejseleder · Stifinder · Bykender · Verdensrejsende · Verdensguide                                 | 20/40/80/160/320   |
| x69 | Uden GPS → Local Legend (`city-gps`)              | 1/5/10/25/50 rigtige på første gæt                                                                                               | 20/40/80/160/320   |
| x70 | På rette spor → Aldrig faret vild (`city-streak`) | 3/7/14/30/100 spildøgn med rigtigt svar i træk; På rette spor · Sporsans · Sikker kurs · Altid på rette spor · Aldrig faret vild | 10/25/50/100/250   |
| x71 | En omgang mere → Hjulminister (`wheel-spins`)     | 7/30/100/200/365 spins                                                                                                           | 25/50/100/200/400  |
| x72 | Fast inventar → Møder altid op (`wheel-streak`)   | 3/7/14/30/100 spildøgn med spin i træk                                                                                           | 10/25/50/100/250   |
| x73 | Hjulets udvalgte (`wheel-jackpot`)                | Ram dagens jackpot (400–1.000) på hjulet                                                                                         | 250                |
| x74 | I sidste øjeblik (`city-last`)                    | Rigtigt svar på femte gæt                                                                                                        | 25                 |
| x75 | Miv-ekspert (`wheel-nits`)                        | 3 miv i træk                                                                                                                     | 25                 |

Hvert trin udbetales én gang. Formuebadge giver ingen levelpoint; spiltrin giver 1/2/3/4/5 point, og x73–75 giver 2/1/1 point. Gamle badges giver 20 bananer pr. point pr. trin, Pioner 60 pr. land, og Årets Dengse 200 efter årets udgang. Midlertidige rekorder giver ingen bananer.

## Bananjack

Alle otte er aktive med statistik, profilvisning, notifikationer og engangsbelønninger pr. trin. Ikonerne ligger i `public/badges/custom/`. Generelle casino-badges kommer senere.

| Nr. | Badge (id)                             | Krav                                       | Bananer          | Point     |
| --- | -------------------------------------- | ------------------------------------------ | ---------------- | --------- |
| x76 | Ved bordet (`jack-rounds`)             | 1/10/50/100/500 runder                     | 10/20/40/75/150  | 1/2/3/4/5 |
| x77 | Bananbanker (`jack-wins`)              | 1/10/25/100/250 vundne hænder              | 10/25/50/100/200 | 1/2/3/4/5 |
| x78 | Bananjack! (`jack-naturals`)           | 1/5/15/50/100 naturlige blackjacks         | 20/40/75/150/300 | 1/2/3/4/5 |
| x79 | Is i maven (`jack-doubles`)            | 1/5/15/30/75 sejre efter fordobling        | 15/30/60/100/200 | 1/2/3/4/5 |
| x80 | Del og hersk (`jack-split`)            | Vind begge hænder efter ét split           | 50               | 2         |
| x81 | To modne i træk (`jack-back-to-back`)  | Naturlig blackjack i to runder i træk      | 100              | 4         |
| x82 | På stregen (`jack-five-card`)          | Præcis 21 med mindst fem kort              | 75               | 3         |
| x83 | Dealeren gik over (`jack-dealer-bust`) | Vind med højst 16, fordi dealeren går over | 25               | 1         |

## Bananditten

| Nr. | Badge (id)                                                                              | Krav                                                | Bananer pr. trin | Point pr. trin |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------- | -------------- |
| x84 | Ved håndtaget → En tur mere → Fast spiller → Maskinkender → Maskinmester (`slot-spins`) | 1/25/100/500/2.000 spins                            | 10/20/40/75/150  | 1/2/3/4/5      |
| x85 | Den betaler → Gevinstjæger → Bananbonus → Maskinen giver → Bananregn (`slot-wins`)      | 1/10/50/100/500 spins med overskud                  | 10/25/50/100/200 | 1/2/3/4/5      |
| x86 | Guldrush → Guldfeber → Guldgraver → Guldåren → Det rene guld (`slot-big-wins`)          | 1/5/15/30/75 spins med mindst 10×                   | 15/30/60/100/200 | 1/2/3/4/5      |
| x87 | Banandittens udvalgte (`slot-jackpot`)                                                  | Jackpot 100×                                        | 250              | 5              |
| x88 | Tre på stribe (`slot-streak`)                                                           | Tre profitable spins i træk; 0× og 1× bryder rækken | 50               | 2              |

Samlet 1.385 bananer og 52 point. Engangsbelønning pr. trin, også efter genindlæsning. Generelle casino-badges er fortsat udskudt.

## Julekalender

| Nr. | Badge (id)                                                                                    | Krav                          | Bananer pr. trin | Point pr. trin |
| --- | --------------------------------------------------------------------------------------------- | ----------------------------- | ---------------- | -------------- |
| x89 | Første låge → Decemberhygge → Halvvejs til jul → Snart juleaften → Lågejæger (`advent-doors`) | 1/6/12/18/24 låger i samme år | 20/20/20/20/20   | 1/1/1/1/1      |
| x90 | Gavmild nisse (`advent-giver`)                                                                | Send første gave              | 20               | 1              |
| x91 | Nogen tænkte på dig (`advent-receiver`)                                                       | Modtag første gave            | 20               | 1              |
| x92 | Selvforkælelse (`advent-self`)                                                                | Find gave til dig selv        | 20               | 1              |
| x93 | Nissen har set dig (`advent-elf`)                                                             | Mød en drillenisse            | 20               | 1              |
| x94 | Julemandens favorit (`advent-santa`)                                                          | Find julemanden               | 20               | 1              |
| x95 | Noget under træet (`advent-physical`)                                                         | Vind fysisk præmie            | 20               | 1              |

Højst 11 point og 220 bananer. Belønnes én gang, også på tværs af år. Ingen særskilt badge for låge 24.

## Dagens bokse · jul

| Nr. | Badge (id)                       | Krav                               | Bananer | Point |
| --- | -------------------------------- | ---------------------------------- | ------- | ----- |
| x96 | Hattrick (`boxes-hattrick`)      | Tre bananpræmier i samme spil      | 20      | 1     |
| x97 | Nisseinvasion (`boxes-elves`)    | Tre drillenisser i samme spil      | 20      | 1     |
| x98 | Triple Miv (`boxes-miv`)         | Tre nitter i samme spil            | 20      | 1     |
| x99 | Den gyldne trio (`boxes-golden`) | 100, 50 og 25 bananer i samme spil | 20      | 1     |

Engangsbelønninger på tværs af år. Den gyldne trio giver også Hattrick, hvis den ikke er opnået tidligere. Badges bevares efter jul; selve spillet er kun åbent 20. november kl. 04.00 til midnat efter 31. december, dansk tid.

## Pakkeleg

| Nr.  | Badge (id)                           | Krav                                                                                                         | Bananer | Point |
| ---- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------- | ----- |
| x100 | Røvrendt (`parcel-empty`)            | Slut uden gaver                                                                                              | 20      | 1     |
| x101 | Seksersekspert (`parcel-sixes`)      | Slå seks seksere i samme pakkeleg, ikke nødvendigvis i træk                                                  | 20      | 1     |
| x102 | Gavegrådig (`parcel-three`)          | Slut med mindst fem gaver                                                                                    | 20      | 1     |
| x103 | Pakkelegs Champ 2026 (`parcel-five`) | Flest gaver ved slutningen; ved uafgjort flest bananer i gaverne, derefter først nået det endelige gaveantal | 20      | 4     |

Kun tilmeldte deltagere i en gennemført pakkeleg kan få dem. Slutbadges beregnes ud fra det endelige ejerskab, før gaver åbnes. Champ 2026 går til én vinder og kræver ikke fem gaver; Gavegrådig gives separat ved mindst tre. Bananer fra alle ejede gaver tæller, også uåbnede, mens badgebonus, saldo, tilmeldingspris og fysisk værdi ikke tæller. Første gang man når gaveantallet bevares, også hvis gaver senere bliver stjålet; serverrækkefølge afgør samtidige tidsstempler. Champ 2026 uddeles kun for 2026. De øvrige belønnes én gang på tværs af år; alle badges bevares efter jul. En aflyst pakkeleg eller et spil helt uden fordelte gaver giver ingen champion.

## Kryds & tværs

| Nr.  | Badge (id)                                  | Krav                                                         | Bananer                                             | Point |
| ---- | ------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------- | ----- |
| x104 | På Tværs #1 · Vinder (`crossword-1-winner`) | Første servergodkendte, helt korrekte løsning på krydsord #1 | 1000 som konkurrencepræmie, ingen ekstra badgebonus | 1     |

Kun én vinder. Andre kan færdiggøre spillet uden bananer eller badge. Før åbningen vises kun menukortet; opgaven er serverlåst. Admin vælger dato/klokkeslæt i dansk tid på /admin/krydsord. Forhåndsvisning kræver admin og uddeler ingen præmie. Vinderen er permanent og kan ikke nulstilles fra admin.

## Roulette

| Nr.  | Badge (id)                                                                                                  | Krav                                                           | Bananer                  | Point             |
| ---- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------ | ----------------- |
| x105 | Farvesans (`roulette-colour-five`)                                                                          | Vind på rød/sort i 5 spillede runder i træk med nettooverskud  | 50                       | 2                 |
| x106 | Farvemester (`roulette-colour-ten`)                                                                         | Vind på rød/sort i 10 spillede runder i træk med nettooverskud | 150                      | 4                 |
| x107 | Første rotation → Med i svinget → Fast ved hjulet → Hjulets stamgæst → Rouletteinventar (`roulette-rounds`) | Spil 1 / 10 / 50 / 100 / 250 afsluttede runder med indsats     | 10 / 20 / 40 / 75 / 150  | 1 / 2 / 3 / 4 / 5 |
| x108 | Første gevinst → Vinderkurs → Medvind → Hjulet makker ret → Banken bæver (`roulette-wins`)                  | Vind 1 / 10 / 25 / 50 / 100 runder med nettooverskud           | 10 / 25 / 50 / 100 / 200 | 1 / 2 / 3 / 4 / 5 |
| x109 | Lige på tallet (`roulette-straight`)                                                                        | Vind på et enkelt tal                                          | 25                       | 1                 |
| x110 | Grøn bølge (`roulette-zero`)                                                                                | Vind på en direkte indsats på 0 eller 00                       | 50                       | 2                 |
| x111 | Fuldtræffer (`roulette-big-win`)                                                                            | Vind mindst 500 bananer netto i én runde                       | 100                      | 3                 |

Man må skifte farve. Tab, lige op og spillede runder uden en vindende farveindsats afbryder rækken; runder uden indsats tæller ikke. Begge belønninger udbetales én gang. Tracking starter med denne funktion; gamle runder rekonstrueres ikke fra den begrænsede historik.

Belønninger gives én gang pr. trin/badge. Trinbadges bruger samme motiv og forskellige kantfarver. Eksisterende rundestatistik tæller med; særskilt optælling af nulgevinster starter med denne funktion. Indsatsen tæller ikke med i nettooverskuddet.

## Wordle

| Nr.  | Badge (id)                           | Krav                                           | Bananer                  | Point             |
| ---- | ------------------------------------ | ---------------------------------------------- | ------------------------ | ----------------- |
| x112 | Ordkløver (`wordle-wins`)            | Løs 1 / 10 / 25 / 50 / 100 dagsord             | 10 / 25 / 50 / 100 / 200 | 1 / 2 / 3 / 4 / 5 |
| x113 | Ordentlig stime (`wordle-streak`)    | Løs ordet 3 / 7 / 14 / 30 / 60 spildøgn i træk | 15 / 30 / 60 / 125 / 250 | 1 / 2 / 3 / 4 / 5 |
| x114 | Ren clairvoyance (`wordle-first`)    | Løs ordet på første forsøg                     | 50                       | 4                 |
| x115 | På falderebet (`wordle-last`)        | Løs ordet på sjette forsøg                     | 20                       | 1                 |
| x116 | Effektiv yapper (`wordle-efficient`) | Løs 10 dagsord på højst tre forsøg hver        | 75                       | 3                 |

Spildøgnet skifter kl. 04 dansk tid. Tabte/oversprungne døgn bryder den aktuelle stime; rekorden bevares. Point og bananer gives én gang pr. badge/trin. Alle fem har egne transparente 3D-ikoner. Trinbadges genbruger motivet med de eksisterende fem kantfarver. Statistik gemmes permanent; beholdte ældre dagsforsøg importeres én gang.

## Doomsday Special

| Nr.  | Badge (id)                                                      | Krav                         | Bananer                                            | Point |
| ---- | --------------------------------------------------------------- | ---------------------------- | -------------------------------------------------- | ----- |
| x117 | På Tværs: Doomsday Special · Vinder (`crossword-marvel-winner`) | Første helt korrekte løsning | 500 som konkurrencepræmie, ingen ekstra badgebonus | 1     |

Øvrige brugere får 50 bananer én gang for at gennemføre Doomsday Special. Vinderen får i alt 500 bananer.

## Købt hjælp i På Tværs

| Nr. | Badge (id) | Krav | Bananer | Point |
| --- | --- | --- | --- | --- |
| x118 | HJÆÆÆÆLP (`crossword-help`) | Køb 1 / 5 / 10 / 25 / 50 bogstaver på tværs af krydsord | 20 / 40 / 60 / 80 / 100 | 1 / 2 / 3 / 4 / 5 |

Hvert betalt, unikt bogstav tæller én gang. Gratis morgenhjælp, genforsøg og admin-preview tæller ikke. Optællingen bruger de permanente købsbilag, ikke den begrænsede transaktionshistorik. Trinmotivet viser Emil på en børnecykel med støttehjul og sut; medaljekanten følger trinnet.

## Nye badges i 3.0

Point nedenfor er den samlede pointværdi på det opnåede niveau. Bananer gives
én gang pr. niveau. Motiverne findes i `public/badges/custom` og i fuld størrelse
i `public/badges/full`.

| Nr. | Badge (id) | Krav | Bananer | Point i alt |
| --- | --- | --- | --- | --- |
| x119 | Sugardaddy (`admin-gift`) | Modtag bananer fra admin | 25 | 1 |
| x120 | Ordkløver → Den menneskelige ordbog (`crossword-completions`) | Gennemfør 3 / 5 / 10 / 15 / 25 forskellige krydsord | 100 / 150 / 250 / 400 / 750 | 2 / 3 / 5 / 7 / 10 |
| x121 | Aktionær (`market-buy`) | Første køb | 25 | 1 |
| x122 | Solgt! (`market-sell`) | Første salg | 25 | 1 |
| x123 | Grønne tal (`market-profit`) | Sælg med mindst 5 % nettofortjeneste | 50 | 2 |
| x124 | Lærepenge (`market-loss`) | Sælg med mindst 5 % nettotab | 25 | 1 |
| x125 | God forretning → Til månen (`market-profit-tiers`) | Sælg med 50 / 100 / 250 / 500 / 1000 % nettofortjeneste | 100 / 150 / 250 / 400 / 750 | 3 / 4 / 6 / 8 / 10 |
| x126 | Den halve banan (`market-big-loss`) | Sælg med mindst 50 % nettotab | 50 | 2 |
| x127 | Papirhænder (`market-paper-hands`) | Sælg en aktie købt for mindre end en time siden | 25 | 1 |
| x128 | Alle æg i én kurv (`market-concentration`) | Ej mindst 3 firmaer, mindst 90 % af aktieværdien i ét og mindst 1000 bananer investeret | 100 | 3 |
| x129 | Flere kurve → Hele butikken (`market-companies`) | Køb i 3 / 5 / 10 / 15 / 20 forskellige firmaer gennem tiden | 50 / 75 / 150 / 250 / 400 | 2 / 3 / 4 / 6 / 8 |
| x130 | Is i maven → Familien arver den (`market-holding`) | Behold mindst en købt aktie i 2 uger / 1 / 3 / 6 måneder / 1 år | 50 / 100 / 200 / 400 / 750 | 2 / 3 / 5 / 8 / 12 |
| x131 | Bananmagnat (`market-magnate`) | Samlet realiseret nettofortjeneste 500 / 1000 / 5000 / 10000 / 25000, tab modregnet | 50 / 100 / 200 / 400 / 750 | 2 / 3 / 5 / 8 / 12 |

Admin-gaver og gennemførte krydsord importeres fra varige bilag og registrerede
gennemførelser. Genforsøg tæller ikke flere gange. Markedsbadges bruger kun
serverbekræftede handler; demoen tæller ikke. Ejertid følger de resterende
købspartier (FIFO), med kalendermåneder, og tidligere opnåede niveauer bevares.


## Flere pakkelegsbadges

De ni badges fra 2.10.1.4 bruger 3.0's centrale point- og bananregler med de aftalte værdier nedenfor. Eksisterende optjening og kvitteringer bevares uden genudbetaling ved overgangen. Zoom bruger egne motiver i fuld størrelse.

| Nr. | Badge (id) | Krav i ét pakkespil | Bananer | Point |
| --- | --- | --- | --- | --- |
| x132 | Seksermaskinen (`parcel-twenty-sixes`) | Mindst 20 seksere | 150 | 4 |
| x133 | Gavetyven (`parcel-steal-ten`) | Stjæl mindst 10 gaver | 100 | 3 |
| x134 | MIV, mine gaver! (`parcel-stolen-ten`) | Få stjålet mindst 10 gaver | 100 | 3 |
| x135 | Tilbage til afsender (`parcel-return-to-sender`) | Stjæl en gave tilbage fra spilleren, der tog den | 25 | 1 |
| x136 | Alle mod mig (`parcel-everyone-against-me`) | Få stjålet gaver af mindst 5 forskellige spillere | 75 | 2 |
| x137 | Grinchen (`parcel-grinch`) | Stjæl fra mindst 5 forskellige spillere | 75 | 2 |
| x138 | Fra nul til jul (`parcel-zero-to-christmas`) | Slut med mindst 5 gaver efter at have haft 0 i stjælefasen | 150 | 4 |
| x139 | Den var min! (`parcel-mine-again`) | Få samme gave stjålet fra dig mindst 3 gange | 75 | 2 |
| x140 | Julemiraklet (`parcel-christmas-miracle`) | Seks på alle dagens 3 slag (spildøgn kl. 04–04) | 100 | 3 |

Point og bananer gives én gang pr. badge på tværs af sæsoner. Gavevalg fra bordet tæller ikke som tyverier.
Permanent, begrænset optælling gemmes sammen med spillets ejerskab, også ved automatiske valg.
Ved opgradering tæller bevarede hændelser med én gang; slettede hændelser gættes ikke.
Alle tidligere gemte slag tæller til sekserbadges. Comeback-badgen kræver nul gaver efter bordet er tømt og mindst fem ved spillets afslutning.

## Shop, profil og På Tværs — 3.0

| Nr. | Badge (id) | Krav | Bananer | Point |
| --- | --- | --- | --- | --- |
| x141 | Ny garderobe (`shop-first-purchase`) | Første køb af en profilramme eller et banner i shoppen | 25 | 1 |
| x142 | Dresscode (`profile-dresscode`) | Udstyr både ramme og banner; standardvalg ved én ejet ting og vinderpræmier tæller | 25 | 1 |
| x143 | Uden støttehjul (`crossword-no-lifelines`) | Gennemfør uden købte bogstaver, tyverier, 50/50 eller ordtjek. Automatisk morgenhjælp er tilladt | 100 | 3 |

Alle tre gives én gang. Tidligere gennemførelser af På Tværs #1 tæller ikke til Uden støttehjul; nye serverregistrerede gennemførelser kan tælle. At genindsende en gammel løsning ændrer ikke dens historiske status.

## Bananasplit — 3.1

| Nr. | Badge (id) | Krav | Bananer | Point |
| --- | --- | --- | --- | --- |
| x144 | Der er altid plads til dessert (`bananasplit-rounds`) | Afslut 1 / 10 / 50 / 100 / 250 runder | 10 / 20 / 40 / 75 / 150 | 1 / 2 / 4 / 7 / 10 i alt |
| x145 | Med kirsebær på toppen (`bananasplit-cherry`) | Fem gode toppings i samme skål | 50 | 3 |
| x146 | Den perfekte split (`bananasplit-perfect`) | Alle tre skåle på maksimum i samme runde | 250 | 6 |
| x147 | Sur dessert (`bananasplit-sour`) | Alle tre skåle tabes på deres første topping i samme runde | 25 | 1 |
| x148 | Jeg tager ingen chancer (`bananasplit-careful`) | Indløs alle tre skåle efter præcis én god topping i samme runde | 25 | 1 |
| x149 | Dessert på husets regning (`bananasplit-profit`) | Mindst 250 bananer netto i én runde, uden badgebonusser | 75 | 3 |

Bananer gives én gang pr. trin. Tier-point er samlede point, ikke point der lægges sammen. Rundebadges tæller først, når alle skåle er afgjort. En skål på maksimum kan udløse kirsebærbadgen, mens de andre fortsætter. Serveren gemmer tællere og kvitteringer atomisk med runden; genindlæsning eller dobbelttryk udløser ikke ekstra badges. Den senest gemte runde kan migreres én gang; ældre slettede runder rekonstrueres ikke.

## Flere førstepladser i På Tværs

| Nr. | Badge (id) | Krav | Bananer | Point |
| --- | --- | --- | --- | --- |
| x150 | På Tværs-mester (`crossword-wins`) | Vind 3 / 4 / 5 / 6 / 7 forskellige På Tværs som første korrekte løser | 250 / 350 / 500 / 750 / 1000 | 4 / 6 / 8 / 10 / 12 i alt |

Tidligere serverregistrerede sejre tæller med. Kun én sejr pr. krydsord; gennemførelser efter vinderen tæller ikke. Bananer gives én gang pr. niveau, point er samlede point ved niveauet.

Næste ledige nummer: **x151**
