# Firmaikoner til aktiemarkedet

24 ikoner til 3.0, designet 27.–30. november 2026. 22 er genereret enkeltvis med det indbyggede image_gen-værktøj. Stenbygaard Stickers genbruger app-logoet fra `branding/logo.png`. Run Together Aalborg genbruger det vedhæftede hvide mærke uændret fra `references/rta-mark-white.png`; appen viser en mørkegrøn baggrund under det.

- `oversigt.png`: samlet forhåndsvisning med firmanavn og ticker.
- `originals/`: de 22 genererede PNG-originaler med transparens.
- `nye-firmaer.png`: Bilde Bear, Mikkel Tours, Dinas Klagecenter og Run Together Aalborg.
- `edits-new-firms-v2.json`: rettelser med drillenissens ansigt til Mikkel Tours og brugerens tatoveringsreference til Bilde Bear. De aktive filer har suffikset `-v2`, og de første versioner er bevaret.
- `prompts.json`: alle prompts og referencer. Hancocks officielle reference er gemt i `references/` med kilde i manifestet.
- `public/market/companies/`: optimerede 512 × 512 WebP-filer til appen.

`app/utils/marketLogos.ts` knytter standardbillederne til firmaernes faste id. MarketLogo bruger et uploadet logo først, ellers standardbilledet. Andre firmaer uden logo viser stadig tickeren. Ingen gemte firmaindstillinger, priser, risici eller handelsdata ændres.

Genskab WebP-filer og oversigten fra projektroden:

```sh
node docs/designs/market-companies/build-preview.mjs
```

Kontrolleret: Nuxt-typecheck og ESLint for de ændrede app-filer; alle 20 billeder indlæses korrekt i den lokale firmaliste som 44 × 44 px. Ikonerne er også gennemgået samlet på lys baggrund.
