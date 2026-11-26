# Platformforbedringer til 3.0

## Brugerflade

- Manglende badges kan filtreres i Stickers, Fællesskab, Daglige spil, Casino,
  På Tværs og Julespil. Antal vises pr. kategori, og relativ fremgang sorterer de
  nærmeste badges først. Sæsonafhængige badges har en kort tilgængelighedstekst.
- Bananlagerets seneste 250 bevægelser kan filtreres efter deres transaktions-id
  i Stickers, Belønninger, Casino og Aktier. Historikken ændres ikke.
- Appens navigation vises, selv om den første stickerindlæsning fejler. Kort,
  stickerliste og profilers stickerstatistik venter på stickers inde i appskallen;
  spil, shop og indstillinger kan åbnes uafhængigt.
- En fælles forbindelsesstatus viser offline/fejlede læsninger og seneste kendte
  opdatering for den relevante side. Kun GET-fejl ved netværksfejl eller HTTP 5xx
  tæller; afviste handlinger og loginfejl vises fortsat af den enkelte side.
- Daglige spil viser resterende forsøg. Gennemførte spil, krydsord og julespil
  bruger den fælles statuskomponent; eksisterende Live-mærker bevares.

## Opdatering af data

Privat økonomi opdateres fortsat hvert minut. Den offentlige økonomioversigt
genhentes kun på sider, som viser den: rangliste, stickerliste og profiler.
Navigation genbruger den fælles opdateringskø med fem sekunders dæmpning.
Roulette poller under indsatser og ved fejl; under spin/resultat anvendes de
eksisterende faseovergange og hentning ved resultatets afsløring. Skjulte faner
bevarer deres eksisterende pause og genhentning ved tilbagevenden.

## Backup og gendannelsestest

Schema 2 tilføjer firmaindstillinger, åbningsdato, rå komprimerede kursblokke og
Bananjacks kortblandingsindstilling til de eksisterende brugere, økonomi,
spilstatus, krydsord, juletræk, stickers, ratings og kommentarer.
Kursbackup anvender ikke grafens reducerede datapunkter.

Admin → System → Test gendannelse opretter en aktuel backup i hukommelsen,
gendanner den til et nyt, tomt lager og sammenligner de skrevne værdier.
Testene kontrollerer desuden læsning gennem de rigtige økonomi-, krydsords- og
kursfunktioner. Testen skriver aldrig tilbage til det aktive lager og er ikke
et værktøj til at gendanne Redis i drift. Afledte caches genopbygges.

Fotos og videoer er URL-referencer i JSON-backuppen; deres binære Blob-filer
kopieres ikke. Pushabonnementer, VAPID-/miljøhemmeligheder og planlagte jobs skal
håndteres særskilt ved en fuld flytning til et nyt miljø. Læsninger på tværs af
datatyper er ikke et atomisk øjebliksbillede under samtidige brugerhandlinger.

## Driftsoverblik

Admin → System viser seneste backup, konfiguration af Redis/Blob/QStash,
planlægningsstatus for julebeskeder og krydsordsbeskeder samt seneste hændelser.
Loggen gemmer højst 100 hændelser, med 30 dages Redis-udløb efter seneste
hændelse. Gentagne ens hændelser dæmpes i ét minut pr. serverproces.
HTTP 5xx på API-ruter og uventede pushfejl registreres uden forespørgselsparametre,
beskedindhold eller tokens. Loggen starter ved denne version; den erstatter ikke
Vercels logs. Konfigureret er ikke det samme som en garanteret fungerende tjeneste.

## Uploadgrænser og oprydning

- Højst 60 nye filer/time og 2 GiB/døgn pr. forbindelse (hashet IP).
  Brugere bag samme forbindelse deler grænsen.
- Klienten oplyser filstørrelsen, som også begrænser uploadtokenet. Ældre klienter
  reserverer den fulde filgrænse. Profilbilleder højst 10 MiB, øvrige højst 100 MiB.
- Reservation og kvoter opdateres atomisk i Redis. Gentaget reservation af samme
  fil med samme størrelse tæller ikke dobbelt; en større fil afvises.
- Kun uploads registreret efter denne version kan ryddes op. Filer under 72 timer,
  referencer fra godkendte/afventende stickers, profilbilleder og firmalogoer samt
  det andet miljø beskyttes. Forsinkede Blob-uploads spores, indtil selve filen
  også er mindst 72 timer gammel.
- Admin kan først undersøge kandidater uden sletning. Den daglige backup starter
  også oprydning efter en gemt backup. Oprydning bruger et aktuelt referencesæt;
  ekstremt gamle kladder, der først indsendes samtidig med oprydningen, er ikke
  transaktionelt låst mod denne kontrol.

## Validering

Automatiske tests dækker eksisterende spil samt kategorier, forbindelsestilstand,
isoleret gendannelse, komplet kursarkiv, atomiske uploadkvoter, døgnskifte,
idempotente gentagelser, beskyttede filer og begrænset driftslog.
Browserkontrol omfatter badgefiltre, historikfiltre, adminstatus, isoleret
gendannelse og en oprydningsforhåndsvisning uden sletning.
