# Julekrydsord — otte valgte tilføjelser

De 125 tidligere ord, placeringer og ledetråde fra chosen-v6 er bevaret. Tilføjet efter brugerens valg:

- ISEN — Skøjteunderlaget
- SÅRE — Gøre ondt
- PÅ — Modsat af
- AR — Efter operationen (ny ledetråd uden ordet sår)
- KAFFE — Varm drik. Lodret fra K i KUL.
- DUKKE — Pigegave. Fra D i PEBERNØDDER gennem K i VANILJEKRANSE.
- BE — Til Gud. Lodret fra B i BAMSE, gennem sidste E i DUKKE.
- MUND — Til maden. Lodret fra M i BAMSE til D i JULEMARKED.

Resultat: 133 ord, 199 krydsninger, 668 bogstavfelter, 47×41 felter, ingen vægge og alle ord forbundet. Åbne blokke: fem 2×2, to 2×3, én 3×2 og én 2×4; de overlapper delvist.

Dette er direkte placeringer, ikke en ny randomiseret søgning. `verify-layout.mjs` genopbygger og kontrollerer hele gitteret uafhængigt. Statistik står i `audit.json`.

## Forslag endnu ikke indsat

`target-proposals.json` indeholder geometrisk kontrollerede enkeltforslag til brugerens nævnte bogstaver. `target-summary.json` er et kortere udvalg. Forslag på samme plads er alternativer.

`compatible-suggestions.json` kontrollerer en samlet mulighed med KOR gennem første K i KRYKKER, PEJS gennem J i BJÆLDEKLANG, FØLG mellem F i OLUF og G i SNEFNUG, FROST fra F i SNEFNUG, SKIFTE gennem første K i KÆLKETUR og F i SKUFFELSE, HUER mellem H i BETLEHEM og R i NISSEFAR og ULDNE mellem U i STJERNESKUD og E i ÆBLESKIVER. Alle syv kan være der samtidig uden vægge, men er ikke tilføjet, før brugeren vælger.

Fortæller kun om layoutforslaget. Ingen ny release eller ændring af spilmenuen.
