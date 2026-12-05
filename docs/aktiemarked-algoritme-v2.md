# Aktiealgoritme v2 — øvre og nedre kursbremse

Godkendt til 3.0. Dette supplerer det historiske v1-grundlag med den mellemvariant, der blev valgt efter den parrede test af 10.000 markedsforløb. Markedet er endnu ikke frigivet på produktion.

## Offentliggjort kurs

Den interne kursmotor beholder sine tilfældige strømme, risikoparametre, virksomhedsperioder, natlukninger, åbningsryk og absolutte kursloft. `logPrice` i den gemte motor er fortsat den interne kurs, og storageformatet beholder version 1. Den samme interne tilstand kan derfor genoptages uden migration eller ny seed.

Alle offentliggjorte kurser går gennem `marketPublishedPrice()` i `server/domains/market/market-model.ts`. For forholdet R = intern kurs / oprindelig startkurs:

```text
R < 0,75: offentliggjort kurs = startkurs × 0,75 / (1 + ln(0,75 / R))
0,75 ≤ R ≤ 3: offentliggjort kurs = intern kurs
R > 3: offentliggjort kurs = startkurs × 3 × sqrt(1 + 2 × ln(R / 3))
```

Den øvre bremse er mellemvarianten (k = 0,5), som gradvist komprimerer ekstra vækst over +200 %. Den nedre bremse, godkendt 3. december 2026, dæmper yderligere fald under −25 % fra oprindelig startkurs. Begge kurver er voksende og sammenhængende med sammenhængende hældning ved tærsklerne. Der er ingen fast nedre kursgrænse, automatisk genopretning eller ændring af de interne tilfældige forløb. Kurvernes styrke og motorens interne loft er ikke produkttekst.

Snapshots og kurshistorik bruger `marketEnginePrices()`, som anvender den fælles priskurve. Handler og alarmer bruger snapshotpriserne; ingen af dem må anvende `exp(logPrice)` direkte. Genberegning af offentliggjorte historiske kurser kræver den samme priskurve. Eksisterende historik omskrives ikke af denne ændring.

## Manuel markedspause

Admin kan efter lanceringen sætte markedet på pause og åbne det igen. Startdatoen forbliver låst. `pausedAt` og afsluttede `pauses` ejes af serveren og kan ikke overskrives via almindelige firmaændringer. Pausen stopper køb, salg, tilfældige kursberegninger og åbningsryk. Ved genåbning springes pausens kalender-minutter over uden at indhente dem som kursudvikling; en uændret genåbningskurs gemmes i historikken. Normale åbningstider gælder fortsat, så genåbning om natten ikke muliggør handel. Motorens tilfældige tilstand og aktive minutter bevares under pausen. Pausehistorikken følger konfigurationen i backup.

## Validering

### Nye børsnoteringer

De 24 oprindelige firmaer beholder deres eksisterende start. Nye firmaer kræver en fremtidig `opensAt` kl. 08.00 Europe/Copenhagen, tidligst markedets start. Der er plads til op til 100 firmaer. Efter markedets start kan eksisterende firmaer ikke fjernes eller få ændret startkurs, risiko eller åbningsdato; nye fremtidige noteringer kan tilføjes.

Kursmotoren tilføjer deterministisk nye firmaers egne RNG-strømme fra markedets oprindelige seed uden at nulstille eksisterende firmaer. Nye firmaers tilfældige tilstand, regimer og egen virtuelle levetid står stille indtil noteringen. Der offentliggøres ingen kurser eller historik før åbningen. Første kurs er den valgte startkurs, uden et åbningsryk på noteringsdagen. Handel afvises på serveren før datoen, og historikken starter ved noteringen. Admin og brugere ser kommende-status samt ny-status de første syv kalenderdage efter den valgte åbning.

### Nedre bremse — 3. december 2026

Alle tre nedre tærskler (−25 %, −35 %, −45 %) blev afprøvet på de samme gemte 10.000 forløb fra den nye seed-test med den eksisterende øvre bremse. Valgt: −25 %. Den offentliggjorte kurve ændres; der køres ikke nye tilfældige forløb, og der tilføjes ingen handler/gebyrer.

| Måling | Kun øvre bremse | Begge bremser |
| --- | ---: | ---: |
| Gennemsnitligt afkast, 30 dage | +9,0403 % | +9,3553 % |
| Gennemsnitligt afkast, 90 dage | +24,8514 % | +25,8111 % |
| Andel aktier med tab over 50 %, 30 dage | 3,3229 % | 2,2233 % |
| Andel aktier med tab over 50 %, 90 dage | 10,5004 % | 8,4613 % |
| Værste observerede slutafkast, 90 dage | −98,1979 % | −84,1389 % |

Antallet af aktier i plus er uændret. Testresultater er observerede slutafkast, ikke garanterede grænser eller maksimale fald undervejs. Tests verificerer begge kurvers monotonicitet, glathed, de godkendte formler og fælles snapshot-/historikpriser samt genoptagelse. Eksisterende lokal historik og allerede genererede preview-simuleringer omskrives ikke.

### Historisk validering af kun øvre bremse — 2. december 2026

Parret følsomhedstest af de eksisterende 10.000 forløb, 24 firmaer, med slutafkast efter 7, 30 og 90 kalenderdage. Dette er ikke 10.000 nye tilfældige simuleringer: Den offentliggjorte kurskurve ændres, den interne stokastiske proces bevares. Det svarer præcist til implementeringen. Benchmark er lige stor startinvestering i alle firmaer uden efterfølgende handler/gebyrer.

| Periode | Gennemsnit før | Gennemsnit efter | Største enkeltaktie før | Største enkeltaktie efter |
| --- | ---: | ---: | ---: | ---: |
| 7 dage | +1,9064 % | +1,9063 % | +241,85 % | +236,91 % |
| 30 dage | +8,8005 % | +8,6909 % | +810,13 % | +438,30 % |
| 90 dage | +27,8666 % | +25,0150 % | +2.516,86 % | +592,73 % |

Efter 90 dage ændres 4,805 % af slutkurserne. Antallet af aktier i plus og alle tab er uændrede. Største observerede gevinst er ikke en garanteret grænse for andre forløb.

Den implementerede serverfunktion er sammenholdt med alle 720.000 slutafkast; største numeriske afvigelse var 2,28 × 10⁻¹³ procentpoint. `tests/market-growth-brake.test.mjs` kontrollerer almindelige priser/tab, det kendte ekstrem, monotonicitet, glathed ved tærsklen samt identiske snapshot-/historikpriser og genoptagelse af motoren.
