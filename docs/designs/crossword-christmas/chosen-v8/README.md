# Julekrydsord — seks valgte forbindelser

De 133 tidligere ord, placeringer og ledetråde fra chosen-v7 er bevaret. Tilføjet med brugerens præcise ledetråde:

- KOR — Julesangere
- FØLG — Kom med
- FROST — Minusgrader
- SKIFTE — .....zone
- HUER — Holde varmen
- ULDNE — Strikket sokker

PEJS er ikke valgt og er derfor ikke indsat. Resultat: 139 ord, 209 krydsninger, 685 bogstavfelter, 47×41 felter, ingen vægge og alle ord forbundet. Åbne blokke: fem 2×2, to 2×3, én 3×2 og én 2×4; de overlapper delvist.

Dette er direkte placeringer, ikke en ny randomiseret søgning. `verify-layout.mjs` genopbygger og kontrollerer hele gitteret uafhængigt. Statistik står i `audit.json`.

## Forslag endnu ikke indsat

`target-proposals.json` indeholder geometrisk kontrollerede enkeltforslag. ALF, NAT og KAGE kan krydse A i STEARIN. De er alternativer med én krydsning, ikke samlet validerede tilføjelser. KRANS/GLANS blev undersøgt, men afvist på grund af tilstødende bogstaver, der ville kræve en væg.

`image-space-proposals.json` undersøger billedfelter fra 3×3 til 5×5, der indeholder ordets nuværende ledetrådsfelt og ligger umiddelbart før svaret. Ingen andre bogstaver eller ledetråde må dækkes. Størrelserne er fundne muligheder, ikke en påstand om de maksimalt mulige størrelser.

`compatible-image-suggestions.json` indeholder fem indbyrdes ikke-overlappende muligheder inden for det aktuelle gitter: SNEMAND (3×4), JULEKUGLE (4×5), FLÆSKESTEG (5×4), BERTRAMSEN (5×5), KRYKKER (5×5). Alle fem kan vælges samtidig uden at flytte de eksisterende ord eller dække andre ledetråde. Ingen billedfelter er endnu indsat/reserveret i selve det valgte layout, så fremtidige ord kan ændre mulighederne.

PYRUS, TINKA, OLUF og BAMSE har ikke plads til mindst 3×3 ved deres nuværende ledetrådsfelter med denne direkte geometri. Flyttede ledetråde og billedfelter forbundet med ekstra pile er ikke undersøgt.

Fortsat kun et layoutforslag; ingen ny release eller ændring af spilmenuen.
