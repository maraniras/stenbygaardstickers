# Nye badges til 3.0

13 selvstændige 3D-motiver til de 13 aftalte badgeserier (33 niveauer i alt).
Genereret med den indbyggede `image_gen`, ikke API/CLI. Motiverne bruger blank
lilla emalje, varmt guld, grønne detaljer og gule bananer, så de passer til appens
eksisterende custom-badges. Selve billedet har ingen medaljering; appen viser
bronze, sølv, guld, platin og diamant efter niveau.

## Motiver

| ID | Serie | Motiv |
| --- | --- | --- |
| admin-gift | Sugardaddy | Gavmild banan med solbriller og lilla jakke, som rækker bananer frem |
| crossword-completions | Krydsord | Grøn krydsordsbog med gul blyant og laurbær |
| market-buy | Aktionær | Aktiecertifikat med banansegl i lilla indkøbskurv, grøn pil ind |
| market-sell | Solgt! | Aktiecertifikat, dokumentbakke og gylden pil ud mod bananmønter |
| market-profit | Grønne tal | Grønne stigende søjler, gylden pil og en banan på toppen |
| market-loss | Lærepenge | Skuffet lilla sparegris, faldende rød pil og bananmønt |
| market-profit-tiers | Store afkast | Bananraket med lilla finner og grønne kurssøjler |
| market-big-loss | Den halve banan | Banan delt i to og faldende rød pil |
| market-paper-hands | Papirhænder | Foldede papirhænder slipper et aktiecertifikat over et timeglas |
| market-concentration | Alle æg i én kurv | Stor kurv med gyldne æg og to små sidekurve med ét æg hver |
| market-companies | Spred risikoen | Lilla porteføljekuffert med miniaturefirmaer |
| market-holding | Diamanthænder | Diamanthænder holder en banan foran et ur |
| market-magnate | Bananmagnat | Banan med høj hat, monokel, stok og bananmønter |

## Filer og forhåndsvisning

- Små transparente ikoner: `public/badges/custom/<id>.webp` (højst 256 px).
- Store transparente udgaver: `public/badges/full/<id>.webp` (1024 × 1024 px).
- Samlet billedoversigt: `docs/designs/new-badges-3.0/oversigt.png`.
- Præcise genererings- og redigeringsprompts:
  `docs/designs/new-badges-3.0/prompts.json`.
- Lokal side: `/preview/nye-badges`. Her kan motiver ses med alle fem ringfarver,
  med de aftalte point/bananpræmier, og åbnes i stor størrelse.

Installationen bruger kun alpha-bevarende trim, skalering og WebP-komprimering.
Illustrationsændringer og fjernelse af uønsket baggrund er udført med image_gen.
De oprindelige genereringer bevares; endelige PNG-kopier findes også lokalt i den
git-ignorerede mappe `.data/new-badge-source-final`.

De 13 badgeserier er nu koblet til badgekataloget, profilkategorier, point,
engangsbelønninger og de eksisterende badgevisninger. Numre: x119–x131.
Admin-gaver og gennemførte krydsord tæller også historisk. Markedsstatistik
opdateres af den interne funktion til afvikling af serverbekræftede handler.
Den offentlige handelsrute er fortsat lukket, indtil den rigtige kursmotor er
koblet på; demo-handler giver ingen badges.
