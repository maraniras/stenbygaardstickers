# Samlet badge-balance (godkendt og implementeret på 3.0-branchen)

Analysen blev lavet og efterfølgende godkendt 26. november 2026 på branchen
`codex/v3.0-aktiemarked`. De godkendte kurver er nu implementeret i runtime.
Der er ikke deployet til prod eller ændret saldi i drift.
Ved den oprindelige analyse havde prod-branchen `main` og 3.0-branchen samme
badgepoint- og belønningsregler (prod-baseline `b7cab32`, release 2.10.1.3).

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
Rapportens scenarie blev først simuleret og er siden implementeret; der er ikke
migreret konti i drift.

Allerede udbetalte bananer bevares. Ingen automatisk efterbetaling eller
tilbagebetaling ved ændrede badgepriser. Gamle udbetalingskvitteringer skal
forblive gyldige; nye badge-id'er vurderes særskilt ved implementering.

## Implementering og kontrol

`shared/utils/badge-balance.ts` er de aktive kurver. De tidligere pointregler er
frosset i `shared/utils/badge-balance-legacy.ts` til migration og reproduktion af
analysen. Analysescriptet bruger eksplicit de gamle point og bananpriser, så den
oprindelige sammenligning kan reproduceres efter ændringen.

Økonomikontoens `badgeBalance` gemmer version 2, fast bonus og migrationstid.
Nye konti får version 2 og bonus 0 fra start. Eksisterende konti migreres inde i
samme CAS eller lokale kontolås, før en ny handling/afregning behandles. Offentlig
økonomivisning opdaterer gamle konti ved første hentning efter skiftet. Den
midlertidige klientprojektion bruger samme beskyttede score, indtil det gemte
resultat er hentet. Bonus følger kontoen og medtages i alle levelberegninger,
rangliste og levelbeskeder; den er ikke en ekstra badge og giver ikke bananer.

Allerede opnåede badgeniveauer markeres som håndteret under migrationen, så nye
priser ikke udløser efterbetaling. Kvitteringer, historik, saldo og peakBalance
bevares. Fremtidige niveauer afregnes efter de nye priser og samme gamle
kvitterings-id'er. Migrationstidspunktet er kontoens første behandling under den
nye version; ved release bør backup og opvarmning af den offentlige økonomi
gennemføres før normal aktivitet. Samtidige gamle og nye skrivende deployments
skal undgås som beskrevet i releasevejledningen.

Profilen viser en forklaring på overgangsbonussen. Badgens niveauoversigt viser
point i alt, mens næste niveau viser pointtilvæksten. De 13 aftalte nye badgeserier
er efterfølgende implementeret med egne motiver og engangsbelønninger (x119–x131).
Aktiepræstationer kræver serverbekræftede handler. Handelsruten er koblet til
kursmotoren og åbner på det planlagte tidspunkt; demoen uddeler ingen præmier.

En lokal migrationsprøve på de 14 hentede offentlige prod-profiler reproducerede
alle de foreslåede beskyttede scorer og bonusser med 0 bananer i saldoændring.
Den prøve kørte kun lokalt; ingen prod-konti blev migreret af analysen.

## Reproduktion

Hotfix 2.10.1.4 er efterfølgende merget ind. Pakkelegsbadges x132–x140 bruger de
samme godkendte præmier (24 point og 850 bananer samlet), nu via 3.0's centrale
balancekonfiguration. Legacy-tabellen indeholder deres allerede udgivne point,
så optjening på prod bevares korrekt ved overgangen. De er eksisterende badges
under migrationen, ikke nye 3.0-badges, der skal genudbetales.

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
