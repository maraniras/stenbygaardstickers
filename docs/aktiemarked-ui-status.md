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

## Demo og afgrænsning

Start v3-worktreet på port 3323. `/marked?demo=1` viser 20 pladsholdere og en demoportefølje med eksempelkurser. Demoen findes kun i udviklingsmiljøet. Kurverne er præsentationsdata og kommer **ikke** fra den gemte algoritme.

Uden demo er grafer og historik tomme, indtil den rigtige motor tilkobles. Handelsknapperne viser kun dialogen; bekræftelse er låst, og serveren afviser handler. En gemt åbningsdato aktiverer ikke i sig selv handel.

## Mangler før lancering

- Brugerens endelige 20 firmaer, tickers og logoer.
- Produktionsmotor baseret på det uændrede tag `aktiealgoritme-v1`, inkl. baggrundsberegning hvert 15. minut, kompakt kurshistorik og adgang ved åbningstidspunktet.
- Atomisk køb/salg med wallets, beholdninger, gebyr og transaktionshistorik; robust håndtering af samtidige handler og gentagne forespørgsler.
- Rigtige portfoliohistorikker korrigeret for ind- og udbetalinger, så procentkurven ikke tæller køb som afkast.
- Tilslutning af den rigtige motor til firma-, portefølje- og investorgrafer samt endelig kontrol af Redis-forbruget.

Algoritmens reference og regler er bevaret i `docs/aktiemarked-algoritme-v1.md`.
