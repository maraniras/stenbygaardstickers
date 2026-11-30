# Forsøg med åbningshop · 30. november 2026

Kun simulering. Ingen appkode, Redis-data, handler eller banansaldi ændres.

## Metode

`run.mjs` indlæser den faktiske `server/domains/market/market-model.ts` og de 20 firmaer fra kataloget. Referencekoden køres uændret. En separat kopi i hukommelsen får et åbningshook ved kl. 08 i Europe/Copenhagen. Nattens lukkekurs springer direkte til den nye åbningskurs. Første lancering har intet hop.

Den normale kursmotor bruger samme seed og identiske almindelige RNG-strømme i begge varianter. Det kontrolleres løbende. Hop udtrækkes fra en separat SHA-256-strøm pr. seed/firma/åbning, med uafhængig chance, retning og størrelse. Retningen er 50/50. Bevægelsernes størrelse er uniformt fordelt inden for intervallet. Loftet på 2.500 bevares; et opadgående hop kan derfor blive afkortet nær loftet.

| Risiko | Sandsynlighed pr. åbning | Foreslået størrelse | Mildere variant |
|---|---:|---:|---:|
| Lav | 5 % | 1–3 % | 1–3 % |
| Mellem | 10 % | 3–7 % | 3–7 % |
| Høj | 15 % | 5–12 % | 4–8 % |

Hovedtesten dækker 365 døgn fra 1. december 2026 kl. 08 dansk tid, seed `opening-comparison-20261130`, med og uden hop. Den mildere variant genbruger samme seed og samme åbninger/retninger. Tre yderligere seeds testes parvist i 90 døgn. Derudover køres 1.000 uafhængige årsforløb pr. risikoklasse med **kun** åbningshop (ingen almindelig kursudvikling eller loft), og 1.000 tilsvarende for den mildere højrisikovariant.

Minutpunkter bruges til min/max og største fald fra en tidligere top. Grafen viser daglige snapshots (med otte betydende cifre). Sammenligningen af alle firmaer er et ligevægtet kursindeks, normaliseret til 100 ved start; det er ikke en simuleret handel med brøkaktier. Afkast er før handelsgebyrer og afrunding.

## Resultater

- 704 hop i hovedåret: 355 op og 349 ned, cirka 1,93 pr. åbning på tværs af markedet.
- Hovedårets ligevægtede kursindeks steg 164,28 % uden hop, 170,62 % med de foreslåede hop og 176,88 % med den mildere højrisikovariant. Dette er ét tilfældigt forløb, ikke et estimat for fremtidigt afkast.
- De tre 90-døgnsforløb gav henholdsvis 21,19 / 6,67 %, −8,16 / −11,52 % og 27,66 / 33,18 % uden/med hop. Åbningshop giver derfor ikke automatisk højere afkast.
- Isolerede åbningshop gav medianafkast på −0,41 / −2,79 / −18,90 % for lav/mellem/høj risiko over 1.000 årsforløb. Den mildere højrisikovariant gav −9,47 %. Gennemsnittene lå nær nul, men medianen falder på grund af sammensætning af procentvise stigninger og fald. Et hop op på 10 % efterfulgt af 10 % ned giver samlet −1 %.
- For høj risiko lå 10.- og 90.-percentilen for åbningshop alene på −64,95 / +92,16 %; med 4–8 % var det −49,29 / +64,75 %. Tallene beskriver kun hoppene, ikke hele aktiealgoritmen.

Forslag: behold 5/10/15 % chance og de foreslåede lav-/mellem-intervaller, men brug 4–8 % for høj risiko. Det er en spildesignvurdering; ikke en optimering af afkast ud fra det ene hovedår.

## Filer og reproduktion

- `results.json`: begge hovedårsvarianter, de tre ekstra 90-døgnsforløb, alle åbningshændelser, isolerede fordelinger og checksum af den indlæste model.
- `summary.json` og `comparison.csv`: kompakt statistik og sammenligning af alle 20 firmaer.
- `chart-config.mjs`: fælles datafunktion til grafen og kontrol af alle 21 firmavalg.
- `build-visual.mjs`: validerer priser, hændelser, klokkeslæt, identiske referenceforløb, uændrede lav-/mellembaner i den mildere variant og grafdata. Genererer samtalens sammenligning.

Fra projektroden:

```sh
node docs/experiments/market-opening-jumps/run.mjs
node docs/experiments/market-opening-jumps/build-visual.mjs
```

Numeriske kontroller er bestået for fem parvise forløb og alle 21 grafvalg. Den separate grafvalidator kunne ikke starte sin `python3`-underproces i dette Windows-miljø; dens validering er derfor ikke rapporteret som bestået.

Implementeret i 3.0: Den godkendte variant bruger 4–8 % for høj risiko. Referencekilderne `reference-market-*.ts.txt` er frosset fra før implementeringen, så forsøget kan reproduceres uændret. `verify-production.mjs` kontrollerer, at den nu implementerede motor matcher alle 7.300 daglige observationer og alle 20 eksakte slutkurser fra den mildere hovedsimulering.
