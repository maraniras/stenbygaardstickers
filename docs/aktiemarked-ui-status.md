# Aktiemarked til 3.0 — lokal forhåndsvisning

Bygget på `codex/v3.0-aktiemarked`. Ikke frigivet på main eller produktion.

## Klar til at prøve

- `/marked`: procentafkast og værdi for egen portefølje, beholdninger med gennemsnitskurs og afkast, største stigninger/fald over 24 timer, samlet firmagraf, søgning, sortering og favoritter.
- Grafvisninger: procent, indeks 100 og bananer. Perioder: time, 6 timer, døgn, 3 og 7 dage. 30, 90, 180 og 365 dage tilføjes efter tilsvarende markedsalder.
- `/marked/firma/[id]`: firmaets egen graf, beholdning, investorer og handelsdialog med hele aktier, indtastning, plus/minus og samlet beløb. Salgsgebyret vises som 5 % af positiv realiseret gevinst.
- `/marked/historik`: visning af brugerens registrerede handler.
- `/marked/portefolje/[name]`: offentlig beholdning for aktive brugere, som ejer aktier.
- `/admin?section=marked`: opret/redigér op til 20 firmaer med navn, ticker, logo, startkurs og risiko. Separat åbningstid i dansk tid. Versionskontrol forhindrer, at samtidige admins overskriver hinanden.
- Favoritter gemmes på brugerens økonomipost. Deaktiverede brugere udelades af investorlisten.
- Køb afrundes op til hele bananer for hele ordren samlet. Hele aktier er fortsat påkrævet. Købsafrundingen skal også bruges af den kommende servermotor; handel er stadig låst.
- Firmagrafen viser bananer og procentafkast samtidig med to skalaer, uden visningsvælger. Porteføljen viser både samlet afkast og et særskilt afkast for den valgte grafperiode.
- Bananlageret linker til markedet og viser værdien af aktiebeholdningen separat fra de disponible bananer.
- Risikobadges med tekst og signalbjælker: grøn/lav, gul/mellem og orange/høj. Vises i firmalister, på firmasiden og i firmaadministrationen.

## Demo og afgrænsning

Start v3-worktreet på port 3323. `/marked?demo=1` viser 20 pladsholdere og en demoportefølje med eksempelkurser. Demoen findes kun i udviklingsmiljøet. Kurverne er præsentationsdata og kommer **ikke** fra den gemte algoritme.

Uden demo er grafer og historik tomme, indtil den rigtige motor tilkobles. Handelsknapperne viser kun dialogen; bekræftelse er låst, og serveren afviser handler. En gemt åbningsdato aktiverer ikke i sig selv handel.

## Mangler før lancering

- Brugerens endelige 20 firmaer, tickers og logoer.
- Produktionsmotor baseret på det uændrede tag `aktiealgoritme-v1`, inkl. baggrundsberegning hvert 15. minut, skrivning til det nye historiklager og adgang ved åbningstidspunktet.
- Atomisk køb/salg med wallets, beholdninger, gebyr og transaktionshistorik; robust håndtering af samtidige handler og gentagne forespørgsler.
- Rigtige portfoliohistorikker korrigeret for ind- og udbetalinger, så procentkurven ikke tæller køb som afkast.
- Tilslutning af den rigtige motor til firma-, portefølje- og investorgrafer samt endelig kontrol af Redis-forbruget.

Algoritmens reference og regler er bevaret i `docs/aktiemarked-algoritme-v1.md`.

## Kurshistorik

De tidligere produktnoter nævnte 72 timers minutpunkter. Det er afløst af brugerens senere ønske om grafer op til et år. Demoen genererer syv dages eksempeldata med ti minutters mellemrum, men gemmer ingen rigtig kurshistorik.

Lager og læse-API er nu implementeret. Den kommende motor skal kalde `appendMarketPrices` med op til 1.440 minutpunkter per batch, højst ét døgn og 20 firmaer. API'et er internt; der er ingen offentlig skriveadgang. Motoren er endnu ikke tilkoblet, så der opsamles endnu ikke rigtige kurser.

- Alle firmaer samles i gzip-komprimerede UTC-dagsblokke. Minutoffset og pris lagres som kompakte talpar uden gentaget timestamp og feltnavne.
- Tre opløsninger opdateres ved skrivning: ét punkt per minut i 7 dage, sidste kendte minut i hvert kvarter i 30 dage og sidste kendte minut per time i 365 dage.
- Læsning vælger opløsning efter punktets alder. Minutpunkter anvendes til og med 7-døgnsgrænsen, kvarterspunkter til og med 30 døgn, timepunkter til og med 365 døgn. Ældre data medtages ikke.
- Redis-blokke udløber automatisk ved UTC-døgnets slutning plus retention; den fysiske sletning kan derfor ligge op til et døgn senere end den rullende læsegrænse. Lokal filstorage rydder tilsvarende ud højst én gang per UTC-døgn.
- De tre opløsninger overlapper i lageret, så der ikke behøves et særskilt, risikabelt komprimeringsjob ved hver aldersgrænse. Der er højst cirka 405 dagsnøgler for hele markedet.
- Ét MGET via den eksisterende Redis EVAL-wrapper læser alle nødvendige dagsnøgler og bevarer Preview-prefix på hver nøgle. Samtidige skrivninger bruger atomisk compare-and-set på alle berørte blokke i Redis. Samme batch kan gentages uden ekstra skrivning; uenige kurser for samme bevarede minut afvises.
- `/api/market/history?range=7d` (og de øvrige tilgængelige perioder) returnerer højst 720 punkter per firma. Første/sidste punkt og lokale toppe/bunde bevares ved udtynding. Samtidige læsninger af samme periode deles, og resultatet caches i 15 sekunder i serverprocessen. Historik skjules før åbningstidspunktet.
- Tilslutning af læse-API'et til de rigtige grafer hører sammen med tilslutning af motoren. Demoens kurver er fortsat syntetiske; gemte kurser og demo blandes ikke.

Det tidligere overslag på 6,5 MB var rå talpar for de valgte aldersintervaller, ikke en garanteret Redis-størrelse. Faktisk lager afhænger af gzip, base64, overlappende opløsninger og nøgleoverhead. Der gemmes ikke dagspunkter efter ét år i denne version.
