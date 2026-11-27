# Firmaikoner til aktiemarkedet

20 ikoner til 3.0, designet 27. november 2026. 19 er genereret enkeltvis med det indbyggede image_gen-værktøj. Stenbygaard Stickers genbruger app-logoet fra `branding/logo.png`.

- `oversigt.png`: samlet forhåndsvisning med firmanavn og ticker.
- `originals/`: de 19 genererede PNG-originaler med transparens.
- `prompts.json`: alle prompts og referencer. Hancocks officielle reference er gemt i `references/` med kilde i manifestet.
- `public/market/companies/`: optimerede 512 × 512 WebP-filer til appen.

`app/utils/marketLogos.ts` knytter standardbillederne til firmaernes faste id. MarketLogo bruger et uploadet logo først, ellers standardbilledet. Andre firmaer uden logo viser stadig tickeren. Ingen gemte firmaindstillinger, priser, risici eller handelsdata ændres.

Genskab WebP-filer og oversigten fra projektroden:

```sh
node docs/designs/market-companies/build-preview.mjs
```

Kontrolleret: Nuxt-typecheck og ESLint for de ændrede app-filer; alle 20 billeder indlæses korrekt i den lokale firmaliste som 44 × 44 px. Ikonerne er også gennemgået samlet på lys baggrund.
