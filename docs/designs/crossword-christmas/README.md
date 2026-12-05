# Julekrydsord — På Tværs: Jule Special

Implementeret til version 3.0.0.0 med id `christmas`. Det godkendte layout fra `chosen-v10/` er importeret i `server/data/crossword-christmas.ts`: 141 ord, 212 krydsninger, 689 bogstavfelter, 47×41 felter og ingen vægge. De fem fotografier er indsat; Bertramsen er 4×3, og bunden af Snedrive flugter med svaret.

Spillet er i spilmenuen med Kommer snart, indtil admin vælger åbningstidspunkt. Derefter vises datoen og nedtælling fra 48 timer før. Starttidspunkt, facit og deltagernes løsninger findes i den fælles adminopsætning. Vinderpræmie: 500 bananer samt juleprofilramme og profilbanner; øvrige gennemførelser giver 50 bananer. Ingen vinderbadge eller fysisk præmie. Starttidspunkt er ikke sat som del af implementeringen.

Den fælles pushplan omfatter annoncering ved gemning af dato, 24 timer og én time før, ved åbning samt vinderbesked. Præmieudbetaling og tildeling af kosmetik bruger spillets egne idempotente receipts. Billedfiler til kosmetik ligger i `public/games/crossword-christmas/`; de originale designs er bevaret i `rewards/`.

Nedenfor følger den historiske dokumentation for den første søgning. Senere valgte layouts er bevaret i mapperne `chosen-v2/` til `chosen-v10/`.

## Søgning og resultat

50.000 deterministiske, randomiserede konstruktions-/forbedringsforsøg med seed 2122026. Hvert forsøg bygger et layout; 47.140 forsøg fik alle 98 ord med. Et forsøg kan genbruge og forbedre tidligere placeringer, så forsøgene er ikke garanteret unikke geometrier.

Prioritet: alle ord, flest krydsninger, dernæst åbne rektangler og kompakt areal. Vægge er altid forbudt. 1.716 gyldige startmoduler med åbne 2×2 er undersøgt som mulige udgangspunkter. Der er ingen garanti for et globalt optimum.

Bedste fund: **98 ord, 133 krydsninger, 571 unikke bogstavfelter, 45 × 40 felter, 0 vægge.** Alle ord hænger sammen. Dette resultat har ingen åbne 2×2 eller større rektangler; flest krydsninger blev prioriteret over rektangler.

`verify-layout.mjs` genopbygger gitteret fra placeringerne og kontrollerer input, alle ord, bogstaver, ledetrådsfelter, krydsninger, tilstødende felter, dimensioner og forbindelse uafhængigt af søgealgoritmen. Resultatet står i `audit.json`.

`words.txt` og `word-list.json` indeholder input. `best-layout.json` indeholder resultat og statistik. `search-layout.mjs` er baseret på den tidligere vægfrie søgning til På Tværs #2, tilpasset de 98 juleord.

## Fem forslag til billedledetråde

- PYRUS: portræt af Pyrus.
- TINKA: portræt af Tinka.
- OLUF: portræt af Oluf fra The Julekalender.
- BAMSE: billede af Bamse.
- JULEKUGLE: foto af RTA-julekuglen.

Forslagene er ikke indsat eller reserveret som store billedfelter endnu. Layoutet har almindelige 1×1-ledetrådsfelter; billeder på eksempelvis 3×3 kræver en efterfølgende tilpasning og ny validering. Brugerens stavning og indhold i ledetrådene er bevaret uden faktuelle rettelser.
