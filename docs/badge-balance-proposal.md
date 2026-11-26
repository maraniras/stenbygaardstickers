# Forslag til samlet badge-balance (ikke aktiveret)

Analysen blev lavet 26. november 2026 på branchen `codex/v3.0-aktiemarked`.
Ingen runtime-regler, saldi eller udbetalingskvitteringer ændres af dette arbejde.
Prod-branchen `main` og 3.0-branchen har samme badgepoint- og belønningsregler
ved analysen (prod-baseline `b7cab32`, release 2.10.1.3).

## Grundlag

En frisk lokal kopi af produktionens offentlige API-data blev hentet fra
`https://stenbygaardstickers.vercel.app`: version, brugere, godkendte stickers,
ratingoversigter, kommentarstatistik og offentlig økonomistatistik. Kopien
indeholder 14 profiler, heraf 12 aktive, og 7 stickers. Der blev ikke hentet
en privat databasebackup eller private krydsordssvar, pushabonnementer og nøgler.
Private admin-tildelinger og fuld gennemførelseshistorik indgår derfor ikke.

Data, personlige sammenligninger og rapporten ligger under den git-ignorerede
mappe `.data/badge-audit`. De skal ikke ind i appens assets eller versionsstyring.

## Balanceprincipper

- Angiv point som **samlet værdi på det nåede niveau**. De gamle værdier er
  pointtilvækst pr. niveau; analysen summerer dem før sammenligning.
- Definér bananpræmier separat. De er stadig engangsudbetalinger pr. nyt niveau,
  uden automatisk sammenkobling til point × 20.
- Giv færre point for blot at gentage casino-runder og flere for vedholdende
  gode resultater. Dæmp overlap mellem verdensdele, lande og rejsepræstationer.
- Bevar 4 point til Ren clairvoyance og Pakkelegs Champ. Giv krydsordsvindere
  4 point og undgå en ekstra badgebananpræmie oven i konkurrencepræmien.
- HJÆÆÆÆLP giver beskedne point og kosmetisk fremgang, men foreslås uden
  bananrefusion for at købe hjælp. Dette er en foreslået ændring, ikke en ny regel.
- Nye aftalte badges har de allerede gennemgåede præmier. Minimum for kostpris
  ved store procentgevinster er ikke besluttet og indgår ikke som skjult regel.

## Overgang

Behold eksisterende levelgrænser: 0 / 15 / 40 / 70 / 110 / 160 / 220 / 290 /
370 / 450. På det aktuelle snapshot falder ingen aktive brugere i level selv
ved en ren genberegning. Beskyttelse af allerede optjente point kan alligevel
undgå, at en bruger oplever at miste en del af sin optjening.

Det anbefalede beskyttede scenarie bruger en fast overgangsbonus: summér hver
brugers pointnedgang på allerede opnåede badges ved skiftet, og læg bonussen
til den nye grundscore. Den er fast, ikke en løbende ny minimumsberegning.
Dermed bevares gammel optjening, mens fremtidige resultater følger den nye kurve.
Bonussen skal vises forståeligt og gemmes idempotent ved en eventuel migration.
Dette er kun simuleret i rapporten; der er ikke migreret data.

Allerede udbetalte bananer bevares. Ingen automatisk efterbetaling eller
tilbagebetaling ved ændrede badgepriser. Gamle udbetalingskvitteringer skal
forblive gyldige; nye badge-id'er vurderes særskilt ved implementering.

## Reproduktion og kontrol

Kør fra worktree-roden:

```powershell
node scripts/audit-badge-balance.mjs .data/badge-audit/prod-public.json .data/badge-audit
node --test tests/badge-balance-audit.test.mjs
```

`scripts/badge-balance-policy.mjs` indeholder alle foreslåede kurver og de
13 aftalte nye badgeserier. `scripts/audit-badge-balance.mjs` bruger de virkelige
badgefunktioner i den eksisterende isolerede testloader; scriptet har ingen
netværks- eller produktionsskrivninger. Det genererer `comparison.md` med alle
badge-niveauer og personers konsekvenser samt `comparison.json` til videre arbejde.

Testene kontrollerer forskellen mellem kumulative point og niveau-totaler,
overgangsbonus, uændrede input/saldi og de aftalte nye tærskler/præmier.
Rapportens banansammenligning er en teoretisk prissammenligning ved dagens
badgepræstationer. Den er hverken en faktisk historisk betalingsopgørelse eller
en komplet økonomisimulation, og den ændrer ikke velstandsbadges rekursivt.
