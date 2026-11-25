# Fælles belønningsdata og offentlig økonomi

Implementeret på 3.0-branchen. Ændrer læsemønster og afledte data, ikke belønningsregler eller adgang til private oplysninger.

## Fælles beregningsgrundlag

`economyContext()` og badge-push bruger samme snapshot af godkendte stickers med afstand, offentlige ratingsummer og kommentarstatistik. Personlige stemmer og brugeres saldi indgår ikke i cachen. Datobestemte regler beregnes fortsat ved brugen af snapshot'et.

I Redis kører skrivninger til stickers, ratings og kommentarer/likes sammen med `INCR reward-context:revision` i én Lua-eksekvering gennem den eksisterende Redis-wrapper. Preview-prefix sættes på alle nøgler inden eksekveringen. Read-only-kommandoer og wallets ændrer ikke kildeversionen.

Hver varm context-læsning tjekker revisionen med én GET. En serverproces genbruger sit resultat i op til 60 sekunder, men kun mens revisionen er uændret. Andre processer kan genbruge det fælles, revisionsmærkede snapshot. Kun én snapshotnøgle (`reward-context:snapshot:v1`, TTL 300 sekunder) beholdes, så ændringer ikke opretter et nyt stort cacheobjekt hver gang. Ældre revisioner bruges aldrig til en nyere kildeversion.

Samtidige læsninger deles. Ved en ændring under genopbygningen prøves igen; ved vedvarende aktivitet bruges en frisk direkte læsning. Returnerede objekter kopieres, så en kalders ændringer ikke forgifter cachen. En fejlet cache-skrivning blokerer ikke saldoopslaget. Lokal filstorage bruger fortsat direkte kildelæsning.

## Offentlig økonomioversigt

`economy-public` er en afledt Redis-hash med kun `EconomyPublic` og interne flag for forfaldne rouletteudbetalinger og gammel stickerbelønningsmigration. Flagene sendes ikke til klienten. Der gemmes ingen ordgæt, kortbunke, transaktionshistorik, aktiehandler eller private kvitteringer i oversigten.

Alle wallet-mutationer opdaterer privat post og offentlig projektion i **samme CAS-script**, efter eventuel indsatsfrist er kontrolleret. Et afvist forsøg ændrer ingen af delene. Lokal udvikling skriver begge under samme brugerkø. Uændrede synkroniseringer bevarer optimeringen, der undgår ekstra skrivninger.

Ved første brug bygges oversigten fra eksisterende konti. Hver konto går gennem CAS, så engangsopbygningen ikke overskriver samtidige wallet-mutationer. Markøren `economy-public-ready:v1` gemmes først, når opbygningen er gennemført. Senere almindelige offentlige opslag bruger kun den lille hash. Private konti læses målrettet, hvis roulette skal afregnes, eller gamle stickerbelønninger skal migreres. Wordle-streakens datobestemte udløb beregnes ved læsning af oversigten.

## Drift og ændringer

- Besparelsen afhænger af trafik, antal kommentarer/stickers og ændringshyppighed. En kildeændring tilføjer en revisionsopdatering; en rigtig wallet-skrivning tilføjer én HSET i det eksisterende CAS-kald. Almindelige offentlige læsninger undgår den store private hash.
- Oversigt og context-cache kan genopbygges fra de autoritative data. Efter gendannelse af en backup skal både `economy-public` og `economy-public-ready:v1` nulstilles, og kildeversionen avanceres. Genstart serverprocesser ved denne administrative nulstilling, så deres lokale readiness-cache også nulstilles.
- Ved første produktionsudrulning skal gamle instanser, som stadig kan skrive wallets uden projektion, være drænet før den endelige engangsopbygning. Nulstil derefter afledt oversigt/readiness og genstart ved behov. Produktion er ikke ændret af denne implementation.
- Nye offentlige felter eller ændret projektionsformat kræver ny indexversion/genopbygning. Ændring af det fælles snapshotformat kræver nyt snapshotversionsnavn. Nye datakilder og nye Lua-skrivere skal indgå i revisionsprotokollen.
- Dette er ikke en cache af saldi: køb, indsatser, belønninger og beskyttelse mod dobbeltbetaling afgøres fortsat på den private wallet.
