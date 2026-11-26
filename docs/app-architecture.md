# Appens områder og økonomi fra 3.0

## Navigation

Appen forbliver én Nuxt-app med fem indgange: Udforsk, Spil, Shop, Fællesskab og
Mig. Fællesskab åbner den eksisterende bruger-/ranglisteside. På Tværs erstatter
navnet Øvrige. Spilsidens eksisterende opdeling bevares; der oprettes ikke en ny
spilforside eller sportsbetting i denne ændring. Aktier har fortsat genvej ved
saldoen og fra bananlageret.

## Serverkode

Forretningsregler og lagring er samlet i `server/domains/`:

- `economy`: saldo, udbetalinger, lagringsformat, transaktionsjournal og admin-tildeling.
- `casino`: Bananjack, Bananditten, roulette og fælles tabsgrænse.
- `market`: firmaopsætning og kurshistorik.
- `crosswords`: spil, identiteter og planlagte beskeder.
- `christmas`: kalender, gavefordeling, pakkeleg og sæsonbeskeder.
- `platform`: fælles adgangsstyring og kontrol af planlagte opgaver.

De tidligere moduler i `server/utils/` er kompatibilitetsindgange, som geneksporterer
de samme funktioner. Eksisterende API-adresser og Nuxt-autoimports bevares.
Fælles infrastruktur som Redis, upload, brugere og notifikationstransport ligger
fortsat i utils. Nye områder bør få egne domæner frem for flere regler i økonomien.

## Saldo og spil på klienten

`GET /api/economy/wallet` returnerer saldo, nyere historik, nulstillingstid,
casinogrænse og et lille resumé af dagens tilgængelighed. Den klargør ikke byens
spørgsmål, Wordle-ord eller lykkehjulets jackpot.

`useEconomy({ daily: true })` henter den eksisterende fulde dagsrespons, mens en
daglig spilside er aktiv. Når sidste daglige forbruger forlader siden, vender
opdateringer tilbage til den lille saldorespons. Konto-/enhedsskift beskytter
fortsat mod sene svar fra den tidligere bruger. Dette reducerer klientens payload
og afhængigheder; økonomisynkronisering læser stadig de private spilregler, der er
nødvendige for korrekt afregning.

## Lagringsformat 2 og journal

Redis:

- `economy`: grundkonto, saldo, krav/kvitteringer, stats og seneste 250 bevægelser.
- `economy-games`: de større private spilfelter, bl.a. daglige spil, kasinohænder,
  kalenderåbninger, købte krydsordsfelter og aktiebeholdning.
- `economy-journal:<navn>`: varige transaktionsposter uden automatisk 250-grænse.
- `economy-public`: offentlig statistik uden private spil og historik.

Grundkonto og spiltilstand læses i ét atomisk Lua-kald med en fælles revision.
Ændringer i saldo, spil, offentlig projektion og nye journalposter committes i
samme compare-and-set. Genforsøg kan ikke overskrive andre enheders ændringer.
Deadlinefølsomme indsatser kontrollerer fortsat Redis-serverens tid før commit.

Eksisterende konti læses i gammelt format. Første ændring migrerer kontoen og
kopierer den gamle gemte historik, inklusive en eventuel post, som netop falder
ud af de seneste 250. Historik, som tidligere allerede var trimmet væk, kan ikke
genskabes. Journaltildelinger deduplikeres ud fra transaktions-id, tidspunkt og
beløb. Journalen er et revisionsspor; den replayes ikke automatisk som saldo.

Lokalt ligger grundkonto, spil og journal i én fil, så penge og spil ikke kræver
flere separate filskrivninger. Den offentlige projektion kan genopbygges.

Journalens storage vokser med aktivitet. Admin henter 100 poster ad gangen og
kan søge videre i ældre sider. Poster over 90 dage kan arkiveres krypteret i Blob;
indeks og korte referencer bliver i Redis. Brugerens normale visning bevarer den
korte historik. Se [drift og gendannelse](v3-release-rehearsal.md).

## Admin giver bananer

Under en brugers banantransaktioner findes Giv bananer med positivt helt beløb
og obligatorisk begrundelse på højst 160 tegn. Serveren kræver admin før læsning
af body/bruger. Tildelingen bruger en unik kvittering og samme atomiske
økonomiopdatering som øvrige belønninger. Netværksgenforsøg bruger samme id.

Journal og brugerhistorik viser `Admin · <begrundelse>`. Admin-login er fælles
adgangskode, så loggen identificerer adminrollen, ikke en navngiven administrator.
Funktionen sender ingen pushbesked i sig selv.

## Fælles tilgængelighed

Admin → System har statustyperne eksisterende regler, skjult, forhåndsvisning,
planlagt åbning, åben og midlertidigt lukket. Skjulte indgange fjernes fra de
relevante menuer; direkte navigation viser en lukket side. Forhåndsvisning er
en informationsside, ikke adgang til et lukket spils private indhold.

Adgangskontrollen er et ekstra lag. Åben tilsidesætter ikke spillets egne
startdatoer, sæsoner, godkendelser, indsatsfrister eller den endnu inaktive
aktiehandelsmotor. Krydsordsdatoer/push styres fortsat fra Krydsord og aktieåbning
fra Aktiemarked. Fælles planlægning åbner kun områdets adgangslag.

Spil- og aktie-API'er kontrollerer adgangen på serveren. Admin og cron er undtaget,
så de kan administrere og afregne et lukket område. Den fælles konfiguration
caches højst fem sekunder pr. serverproces; klienter opdaterer ved navigation,
tilbagevenden og løbende samt ved den planlagte åbningstid. Nye områder starter
skjult, som Sport. Ingen sportsfunktion eller ny menuindgang aktiveres her.

## Kontrol af tidsbestemte opgaver

Planlægning af QStash-jobs registrerer forventet køretid. Autoriserede callbacks
registrerer start, succes og fejl; overvågningsfejl må ikke blokere selve jobbet.
Admin markerer manglende eller hængende jobs efter fem minutters tolerance og
backup, som mangler eller er over 36 timer gammel i drift. Annullerede/flyttede
krydsordsdatoers forventninger filtreres fra oversigten.

En vellykket callback er ikke en kvittering fra telefonen. Den eksisterende
pushstatus og leveringslog er stadig relevante. Der tilføjes ikke nye eksterne
overvågningstjenester eller hyppigere Vercel-cronjobs i denne ændring.

## Backup og senere release

Backups indeholder nu også områdestyring og den fulde gemte transaktionsjournal.
Gendannelsestesten opbygger det nye lokale layout i et tomt, isoleret lager.
Filer/videoer er fortsat referencer, og snapshots på tværs af datatyper er ikke
globale transaktioner under samtidig aktivitet.

Dette er en datamigrering: en release skal have backup og en kontrolleret
overgang. Ældre serverversioner kan ikke skrive til det nye lagringsformat.
En tilbagevenden til gammel serverkode kræver konvertering af en backup til det
gamle layout; et almindeligt deploy-rollback alene er ikke tilstrækkeligt.
Arbejdet ligger på 3.0-branchen og er ikke sat i drift af denne ændring.

## Badge-balance fra 3.0

Badgepoint er nu niveauets samlede værdi. Bananpræmier er eksplicitte og gives
fortsat én gang pr. nyt niveau. Eksisterende konti får en idempotent overgangsbonus
før næste kontoændring, så optjente point ikke falder ved skiftet. Saldi og gamle
udbetalinger ændres ikke. Levelgrænserne er uændrede. Se
[balance og migrationskontrol](badge-balance-proposal.md).
