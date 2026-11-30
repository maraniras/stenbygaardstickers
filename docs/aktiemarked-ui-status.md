# Aktiemarked til 3.0 — implementeret lokalt

Bygget på `codex/v3.0-aktiemarked`. Ikke frigivet på main eller produktion.

## Klar til at prøve

- `/marked`: procentafkast og værdi for egen portefølje, beholdninger med gennemsnitskurs og afkast, største stigninger/fald i seneste handelssession, samlet firmagraf, søgning, sortering og favoritter.
- Grafvisninger: procent, indeks 100 og bananer. Perioder: time, 6 timer, døgn, 3 og 7 dage. 30, 90, 180 og 365 dage tilføjes efter tilsvarende markedsalder.
- `/marked/firma/[id]`: firmaets egen graf, beholdning, investorer og handelsdialog med hele aktier, indtastning, plus/minus og samlet beløb. Salgsgebyret vises som 5 % af positiv realiseret gevinst.
- `/marked/historik`: visning af brugerens registrerede handler.
- `/marked/portefolje/[name]`: offentlig beholdning for aktive brugere, som ejer aktier.
- `/admin?section=marked`: opret/redigér op til 24 firmaer med navn, ticker, logo, startkurs og risiko. Separat åbningstid i dansk tid. Versionskontrol forhindrer, at samtidige admins overskriver hinanden.
- Favoritter gemmes på brugerens økonomipost. Deaktiverede brugere udelades af investorlisten.
- Køb afrundes op til hele bananer for hele ordren samlet. Salgsudbetalingen rundes ned til hele bananer. Gebyr: 5 % af positiv FIFO-gevinst. Hele aktier er påkrævet.
- Firmagrafen viser bananer og procentafkast samtidig med to skalaer, uden visningsvælger. Porteføljen viser både samlet afkast og et særskilt afkast for den valgte grafperiode.
- Bananlageret linker til markedet og viser værdien af aktiebeholdningen separat fra de disponible bananer.
- Risikobadges med tekst og signalbjælker: grøn/lav, gul/mellem og orange/høj. Vises i firmalister, på firmasiden og i firmaadministrationen.

## Demo og afgrænsning

Start v3-worktreet på port 3323. `/marked?demo=1` viser de 24 konfigurerede firmaer (eller pladsholdere før indlæsning) og en demoportefølje med eksempelkurser. Demoen findes kun i udviklingsmiljøet. Kurverne er præsentationsdata og kommer **ikke** fra den gemte algoritme.

Uden demo åbner den rigtige motor automatisk ved den valgte dato, når mindst ét firma er oprettet. Indtil da er handel låst. Bekræftelsen henter pris, FIFO-gebyr og total fra serveren. Ændrede/udløbne kurser kræver en ny bekræftelse. Saldoen opdateres visuelt efter succesbeskeden. Gentagne forespørgsler bruger samme varige handelsbilag og kan ikke handle igen.

Porteføljeafkast beregnes med andelsregnskab: ind- og udbetalinger ændrer ikke afkastet; gebyrer og afrunding tæller som omkostninger. De komplette handelsbilag gemmes privat, mens investorlisten bruger walletens atomiske offentlige beholdningsoversigt. Startkurs, risiko og firmalisten låses ved åbning; navn, ticker og logo kan fortsat redigeres.

## Før lancering

Alle 24 firmaer og logoer er klar. Åbningsdatoen mangler; den vælges i admin og betyder altid kl. 08.00 Europe/Copenhagen. Lokal udvikling og Preview sender ingen markedspush eller QStash-job.

## Drift

Motoren kører hvert 15. minut gennem én QStash-schedule med fast id. Den oprettes automatisk i Production med eksisterende QSTASH_TOKEN; lokalt og Preview oprettes ingen eksterne job. Admin viser manglende opsætning. Callback kræver et særskilt HMAC-token. Jobstatus kan ses under systemdrift. Se [QStashs schedule-API](https://upstash.com/docs/qstash/api-reference/schedules/create-a-schedule).

Ved aktivitet indhentes også nyeste afsluttede kursminut. En serverproces genbruger motoren inden for samme minut; grafdata deler cache i 15 sekunder. Inaktivitet ændrer ikke kursforløbet. Ved længere driftsstop gendannes højst ét døgn pr. kald, hvorefter handel afvises indtil motoren er ajour. Samtidige arbejdere bruger CAS og deterministiske historikbilag. Backup tager et konsistent motor-/historiksnapshot inklusive skjult RNG-tilstand.

Algoritmens reference og regler er bevaret i `docs/aktiemarked-algoritme-v1.md`.

## Kurshistorik

De tidligere produktnoter nævnte 72 timers minutpunkter. Det er afløst af brugerens senere ønske om grafer op til et år. Demoen genererer syv dages eksempeldata med ti minutters mellemrum, men gemmer ingen rigtig kurshistorik.

Lager og læse-API er koblet til motoren. `appendMarketPrices` modtager højst 1.440 minutpunkter per batch, højst ét døgn og 24 firmaer. API'et er internt; der er ingen offentlig skriveadgang. Historik begynder først ved markedets åbning.

- Alle firmaer samles i gzip-komprimerede UTC-dagsblokke. Minutoffset og pris lagres som kompakte talpar uden gentaget timestamp og feltnavne.
- Tre opløsninger opdateres ved skrivning: ét punkt per minut i 7 dage, sidste kendte minut i hvert kvarter i 30 dage og sidste kendte minut per time i 365 dage.
- Læsning vælger opløsning efter punktets alder. Minutpunkter anvendes til og med 7-døgnsgrænsen, kvarterspunkter til og med 30 døgn, timepunkter til og med 365 døgn. Ældre data medtages ikke.
- Redis-blokke udløber automatisk ved UTC-døgnets slutning plus retention; den fysiske sletning kan derfor ligge op til et døgn senere end den rullende læsegrænse. Lokal filstorage rydder tilsvarende ud højst én gang per UTC-døgn.
- De tre opløsninger overlapper i lageret, så der ikke behøves et særskilt, risikabelt komprimeringsjob ved hver aldersgrænse. Der er højst cirka 405 dagsnøgler for hele markedet.
- Ét MGET via den eksisterende Redis EVAL-wrapper læser alle nødvendige dagsnøgler og bevarer Preview-prefix på hver nøgle. Samtidige skrivninger bruger atomisk compare-and-set på alle berørte blokke i Redis. Samme batch kan gentages uden ekstra skrivning; uenige kurser for samme bevarede minut afvises.
- `/api/market/history?range=7d` (og de øvrige tilgængelige perioder) returnerer højst 720 punkter per firma. Første/sidste punkt og lokale toppe/bunde bevares ved udtynding. Samtidige læsninger af samme periode deles, og resultatet caches i 15 sekunder i serverprocessen. Historik skjules før åbningstidspunktet.
- Læse-API'et bruges af de rigtige grafer. Demoens kurver er fortsat syntetiske; gemte kurser og demo blandes ikke. Backups bevarer også de overlappende kvarters- og timeblokke, så arkivet fortsat virker efter minutblokkenes udløb.

Det tidligere overslag på 6,5 MB var rå talpar for de valgte aldersintervaller, ikke en garanteret Redis-størrelse. Faktisk lager afhænger af gzip, base64, overlappende opløsninger og nøgleoverhead. Der gemmes ikke dagspunkter efter ét år i denne version.

Lokal driftsmåling 26. november: syv simulerede dage med 20 firmaer gav 122.640
virtuelle minutter, cirka 3,0 MB base64-kodet komprimeret historik og 5,7 KB
motortilstand. Selve beregningen tog cirka 0,16–0,29 sekunder pr. simuleret døgn
på denne maskine. Ekstrapolation med fulde døgn og maksimale overlappende
blokke giver cirka 6–7 MiB for de valgte opbevaringsperioder. Det er en
stikprøvebaseret størrelse, ikke en garanti; wallet, handelsbilag og nøgleoverhead
kommer oveni. Historikindfletningen bruger bucket-indeks, så store
genberegningsbatches ikke laver en lineær søgning for hvert kursminut.

## Daglig åbningstid (30. november 2026)

Efter den planlagte lancering er handel åben hver dag kl. 08.00–20.00 i Europe/Copenhagen. Serveren afviser nye køb og salg uden for åbningstiden; klienten skifter status ved grænsen uden at ændre sin netværkspolling.

Kursmotoren og dens RNG-/algoritmeur står stille om natten. Ved næste åbning beregnes først et eventuelt åbningshop fra gårsdagens lukkekurs, hvorefter almindelige kursminutter fortsætter. Der efterberegnes ingen skjult natlig kursudvikling. Allerede gemt historik og beholdninger bevares.

Grafernes tidsakse komprimerer kl. 20–08, inklusive de 11/13 timer omkring sommertidsskift. Virkelige tidsstempler bevares i historik, akseetiketter og markøren. Kalenderperioderne ændres ikke til handelsdage; om natten slutter grafperioden ved seneste lukkekurs, så selv timegrafen stadig kan vises. Porteføljeafkast og firmagrafer er tilgængelige under nattelukning.

Testet: danske åbnings-/lukkegrænser, både sommertidsskift, deterministisk genoptagelse over natten, uændrede kurser/RNG under lukning, bevaret historik/portefølje samt afviste køb/salg uden saldopåvirkning.

## Åbningshop (implementeret 30. november 2026)

Ved hver daglig genåbning kl. 08 får hvert firma én lodtrækning: lav risiko 5 % chance for 1–3 %, mellem 10 % chance for 3–7 % og høj 15 % chance for 4–8 %. Retningen er 50/50. Første lancering beholder startkurserne, også hvis den planlægges uden for handelstiden. Loftet på 2.500 gælder fortsat.

Hoppet beregnes før den første åbningskurs publiceres eller kan bruges til handel. Separat privat seed og en deterministisk udtrækning pr. firma/åbning bevarer det normale RNG-forløb. En gemt markør for seneste åbning forhindrer gentagelse ved nye kald, batchgrænser, CAS-genforsøg og servergenstart. Ældre motorposter opgraderes uden at ændre en allerede offentliggjort åbningskurs. Seed og markør indgår kun i den private motor/backup og eksponeres ikke i markedssvaret.

Den mildere variant er valgt på baggrund af `docs/experiments/market-opening-jumps`. Eksperimentets referencekilder er nu frosset sammen med resultatet, så sammenligningen fortsat kan reproduceres efter implementeringen.

## Info, startpåmindelser og kursalarmer (30. november 2026)

Infoknappen ved Overblik/Firmaer/Historik forklarer åbningstider, risiko, handelsomkostninger og afkast. De rigtige markedssider viser seneste kurstidspunkt fra serverens quoteAt. Demoen mærkes som eksempelkurser.

Startdato annonceres én gang pr. dato, med planlagte beskeder 24 timer før, én time før og ved første åbning. QStash bruger eksisterende token, autentificerede callbacks og relæer ved lange ventetider. Ændrede/slettede datoer gør gamle callbacks virkningsløse. Pushindstillinger respekteres, og status vises i admin.

På firmasiden kan brugere oprette op til 20 personlige kursalarmer. Serveren vælger over/under ud fra den aktuelle kurs. Gemte minutkurser genafspilles i afgrænsede døgnbatches, så en kortvarig passage mellem kontroller også udløser alarmen. Uden besøgende kontrollerer det eksisterende 15-minuttersjob; ved aktivitet køres kontrollen efter kursopdateringen uden at blokere svaret.

Udløste alarmer gemmes, mens levering afventer eller fejler. Parallelle arbejdere tager en tidsbegrænset lease. Efter vellykket levering slettes alarmen. Ved delvise pushfejl genforsøges med samme notifikationstag. Alarmer uden aktive abonnementer eller med fravalgt alarmtype afventer brugerens indstillinger. Deaktiverede brugere modtager intet. Alarm- og påmindelsesstatus indgår i backup/gendannelse.
