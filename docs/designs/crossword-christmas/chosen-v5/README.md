# Julekrydsord — ORD, REGN og DS

De 119 eksisterende ord, ledetråde og placeringer fra chosen-v4 er bevaret. Tilføjet præcis som anvist:

- ORD — Her er mange. Vandret fra sidste O i TRADITION.
- REGN — Vådt. Lodret fra R i ORD, gennem E i SNESTORM til N i RIBBENSTEG.
- DS — Nintendo. Lodret fra D i ORD til S i SNESTORM.

Resultat: 122 ord, 178 krydsninger, 644 bogstavfelter og ingen vægge. ORD ligger oven på en del af SNESTORM; forbindelserne danner en åben 3×2-blok, som også indeholder to overlappende 2×2-blokke. Alle ord hænger sammen.

`verify-layout.mjs` genopbygger og kontrollerer hele gitteret uafhængigt. Dette er direkte placeringer, ikke en ny randomiseret søgning. Statistik står i `audit.json`.

## Forslag, endnu ikke indsat

`marcipan-connections.json` indeholder to samlet validerede muligheder uden vægge:

- GRAN lodret fra G i RIBBENSTEG og ALTER vandret fra A i GRAN til R i MARCIPAN.
- SNEDRIVE eller alternativt SNEKUGLE vandret gennem sidste N i MARCIPAN og sidste E i NISSEHUE.

GRAN + ALTER + ét af de to sneord giver tilsammen fem nye krydsninger. Begge treords-kombinationer er kontrolleret mod hele chosen-v5-layoutet, inklusive ledetrådsfelter. De ændrer ikke det valgte layout, før brugeren vælger.
