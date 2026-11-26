# 3.0: drift, journal og releasekontrol

Dette arbejde ligger på `codex/v3.0-aktiemarked`. Der er ikke deployet til prod,
ændret kursalgoritme eller indført en ny pausefunktion for spil.

## Lagring og målrettede læsninger

`storageVersion: 2` adskiller saldo, spiltilstand og revisionsjournal. Nye
spildokumenter har `encoded: true`: hver feltværdi er en JSON-streng. Det bevarer
tomme arrays gennem Redis Lua/cjson. Læseren understøtter også den tidligere
version 2 uden `encoded`. `readEconomySlice` kontrollerer revisionerne og henter
kun de ønskede spilfelter; skrivninger bruger fortsat hele kontoen og samme CAS.

Saldo, spiltilstand, nye journalposter, journalindeks og en eventuel badgeopgave
committes i samme Lua-opdatering. Lokalt serialiserer en fælles kontolås både
økonomiændringer og arkivering.

## Journal og arkiv

Admin læser 100 poster pr. side med en stabil cursor. Søgefeltet filtrerer de
gennemgåede sider; knappen søger videre i ældre poster. Der laves ikke et fuldt
fritekstindeks i Redis. Det første besøg opbygger manglende tidsindeks én gang.

Arkivering flytter op til 500 poster, som er over 90 dage gamle, til gzip og
AES-256-GCM. Nøglen afledes af det eksisterende spils hemmelige nøgle, som derfor
skal bevares. Blob indeholder kun krypterede bytes. Manifest og korte referencer
erstatter først journaldata efter en sammenlignet atomisk skrivning. Indeks og
referencer bliver i Redis, så pladsforbruget forsvinder ikke helt. Et afbrudt
forsøg kan efterlade en ubrugt krypteret Blob; det må aldrig medføre tab af data.

Den daglige backup gennemgår op til tre konti til arkivering efter rotation.
Admin kan også starte arkivering for en enkelt konto. Backups opløser
arkivreferencer og indeholder hele den tilgængelige journal. Historik, som var
slettet før journalfunktionen blev indført, kan ikke genskabes.

## Holdbare baggrundsopgaver

Økonomiændringer gemmer en sammenslået badgeopgave pr. bruger. En ældre workers
kvittering kan ikke fjerne en nyere opgave. Personlige beskeder via `notifyUser`
og badge-/levelbeskeder gemmes på brugeren i samme CAS som aktivitet og
badgestatus, før afsendelse forsøges. Køen respekterer deaktivering og aktuelle
notifikationsindstillinger ved levering.

Fejl giver ventetid og genforsøg; efter ti fejl vises jobbet som fejlet i
Admin → System, hvor det kan frigives til et nyt forsøg. Gendannelse køres ved
API-trafik højst én gang i minuttet pr. serverproces og via den daglige backup.
Dette er ikke en garanti for et genforsøg hvert minut, når appen er inaktiv.
Eksisterende QStash-planlægning og offentlige massebeskeder bruger deres hidtidige
forløb. En push kan leveres igen ved et nedbrud mellem afsendelse og kvittering;
telefonens modtagelse er ikke transaktionel. Stabile tags begrænser dubletter.

## Kontrol før release og rollback

1. Kør lint, formattering, typecheck, tests og produktionsbuild. CI bruger en
   isoleret Redis 7.4-service. Windows kan bruge `REDIS_TEST_SERVER` med en lokal
   testserver; `REDIS_TEST_REQUIRED=1` gør manglende Redis til en fejl. De lokale
   integrationstests er kørt mod Redis 5.0.14.1 med rigtige Lua-kald og samtidige
   indsatser/udbetalinger. De kontakter aldrig driftens Redis eller push-enheder.
2. Tag og kontrollér en frisk backup før skift af lagringsformat. En backup på
   tværs af datatyper er ikke et globalt transaktionssnapshot under aktivitet.
   Ved en faktisk gendannelse skal skrivende trafik være standset.
3. `tests/release-and-user-improvements.test.mjs` kører den arkiverede gamle
   økonomikode fra `d64b809`, opgraderer data, konverterer til gammelt format,
   skriver med gammel kode og opgraderer igen. Saldo, spil og audit bevares,
   og allerede kvitterede belønninger udbetales ikke igen.
4. Forbered en rollbackfil offline:
   `node scripts/prepare-rollback.mjs backup.json rollback.json`.
   Output skal være en ny fil. Scriptet kontakter ikke Redis. Det indeholder
   lokalt gendannelseslayout og en eksplicit økonomiplan til Redis; det er ikke
   en komplet automatisk produktionsgendannelse. Øvrige backupdata, nøgleprefix,
   tokens, miljø og revisioner skal kontrolleres inden anvendelse i et isoleret,
   tomt destinationslager. Preview skal fortsat bruge `dev:`-prefix.
5. Almindelig Vercel rollback alene er utilstrækkelig efter migreringen: gammel
   serverkode kan ikke læse det nye layout. Brug en kontrolleret gendannelse
   frem for at køre gammel og ny økonomikode samtidigt.

## Brugerflade

`/praemier` samler egne åbnede fysiske præmier med udleveringsstatus. Siden
afslører hverken fremtidige kalendergaver eller andre brugeres uåbnede pakker.
Den findes fra Mig og egen profil. Visningsvalg gemmes pr. fane i
sessionStorage: markedets søgning, sortering og grafer samt profilfaner og
badgefiltre. Gemte scrollpositioner gendannes, mens indhold indlæses, og
gendannelsen stopper straks ved brugerens egen navigation i siden.
