// "Hvad er nyt" (/nyheder). Kun ting brugerne kan mærke – ikke admin, backup o.l.
// Nyeste først. Udfyld date, når versionen kommer på den rigtige app.
export interface ReleaseSection {
  title: string
  intro?: string
  badges?: string[]
  items: (string | { text: string; children: string[] })[]
}
export interface Release {
  version: string
  /** YYYY-MM-DD – mangler den, vises "Ny" */
  date?: string
  /** Optional mobile push for this release. */
  push?: { title: string; body: string; url: string }
  notes: string[]
  sections?: ReleaseSection[]
}

export const CHANGELOG: Release[] = [
  {
    version: '3.1.3.3',
    date: '2027-01-02',
    notes: ['Fanen Jul under Spil vises kun i julesæsonen.'],
  },
  {
    version: '3.1.3.2',
    date: '2026-12-28',
    notes: ['Præmieoversigten kan nu filtreres efter vinder.'],
  },
  {
    version: '3.1.3.1',
    date: '2026-12-27',
    notes: ['Afleveringsstatus for fysiske præmier opdateres nu fra én samlet oversigt.'],
  },
  {
    version: '3.1.3.0',
    date: '2026-12-25',
    notes: [],
    sections: [
      {
        title: 'Shop',
        items: [
          'Når der ikke er udsalg, ligger **Dagens tilbud på 5 %** og **Ugens tilbud på 7,5 %** øverst i shoppen. Begge har deres egen nedtælling.',
        ],
      },
      {
        title: 'På Tværs',
        items: [
          '**Ryd alle røde bogstaver** med ét tryk. Knappen vises kun, når der er røde bogstaver på brættet.',
          'Hvert felt husker de bogstaver, der er markeret som forkerte. De vises med rødt på tastaturet og kan ikke vælges igen i det felt.',
        ],
      },
    ],
  },
  {
    version: '3.1.2.0',
    date: '2026-12-17',
    notes: [],
    sections: [
      {
        title: 'Bananasplit',
        items: [
          '**Spis alle** indløser alle skåle med gode toppings med ét tryk.',
          'Mere kompakt mobilvisning med bedre afstand mellem skåle, beløb og knapper. Kryds og flueben sidder samme sted.',
          'Hurtigere respons, når du vælger toppings eller spiser dine skåle.',
        ],
      },
      {
        title: 'Bananbørsen',
        items: [
          'Sammenlign din porteføljes afkast med andre investorer direkte på overblikket.',
          'Fire nye sammenligningsindeks dækker hele Bananbørsen samt lav, mellem og høj risiko.',
          'Grafen viser procentvis udvikling over en fælles periode.',
        ],
      },
    ],
  },
  {
    version: '3.1.1.1',
    date: '2026-12-16',
    notes: [],
    sections: [
      {
        title: 'På Tværs',
        items: ['Rettede enkelte ledetråde i På Tværs #4.'],
      },
    ],
  },
  {
    version: '3.1.1.0',
    date: '2026-12-15',
    notes: [],
    sections: [
      {
        title: 'På Tværs #4',
        items: [
          'En ny På Tværs med 130 ord og billedledetråde er klar til at få et åbningstidspunkt.',
          'Den første, der løser den, vinder 1.000 bananer samt en eksklusiv profilramme og et profilbanner. Øvrige løsninger giver 50 bananer.',
        ],
      },
      {
        title: 'Bananbørsen',
        items: [
          'Firmalisten viser nu dagens procentvise udvikling under kursen. Når børsen er lukket, vises den senest afsluttede handelsdag.',
        ],
      },
      {
        title: 'Kortet',
        items: [
          'Banansaldoen og genvejen til Bananbørsen er fjernet fra kortsiden, så der er mere plads til kortet.',
        ],
      },
    ],
  },
  {
    version: '3.1.0.2',
    date: '2026-12-14',
    notes: [],
    sections: [
      {
        title: 'Bananbørsen',
        items: [
          'Afkastet opdateres korrekt lige efter køb og salg, så nye handler ikke midlertidigt vises som gevinst eller tab.',
          'En loader erstatter den kortvarige Bananbørsen åbner snart-visning under indlæsning.',
          'Firmagrafer viser dine køb med blå prikker og salg med røde.',
          'Mindre afstand mellem firmanavn og ticker i firmalisten.',
        ],
      },
      {
        title: 'Appnavn og ikon',
        items: [
          'Forbedrede navn- og ikonoplysninger til iPhone med Stenbygaard Stickers og appens logo.',
        ],
      },
    ],
  },
  {
    version: '3.1.0.1',
    date: '2026-12-12',
    notes: [],
    sections: [
      {
        title: 'Bananbørsen',
        items: [
          'Firmalisten giver lange firmanavne mere plads, viser risikobadges uden overlap og bruger den korte status Lukket.',
        ],
      },
      {
        title: 'På Tværs-mester',
        badges: ['crossword-wins'],
        items: [
          'En ny badgeserie belønner 3, 4, 5, 6 og 7 førstepladser i På Tværs. Tidligere registrerede sejre tæller også.',
        ],
      },
    ],
  },
  {
    version: '3.1.0.0',
    date: '2026-12-11',
    push: {
      title: '🆕 Ny opdatering · Version 3.1.0.0',
      body: 'Nogen der skal have en bananasplit?',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'Bananasplit',
        badges: [
          'bananasplit-rounds',
          'bananasplit-cherry',
          'bananasplit-perfect',
          'bananasplit-sour',
          'bananasplit-careful',
          'bananasplit-profit',
        ],
        items: [
          'Et nyt casinospil med tre skåle banana split. Byg hver skål større med gode toppings, og tag gevinsterne hjem hver for sig.',
          'Seks nye badges belønner både aktivitet, gode skåle, uheld og forskellige måder at spille på.',
          'En rådden topping taber kun den pågældende skål. Efter fem gode toppings indløses skålen automatisk.',
          'På profilen kan du følge dine runder, samlede netto og største gevinst i Bananasplit.',
          'Casinoets spilnavne har fået et fælles udtryk med Banan eller Banana fremhævet',
        ],
      },
    ],
  },
  {
    version: '3.0.0.3',
    date: '2026-12-09',
    notes: [],
    sections: [
      {
        title: 'Morgenstatus i På Tværs',
        items: [
          'Er du i gang med et krydsord uden vinder, får du en push kl. 06, når det daglige tjek er tilgængeligt.',
          'Beskeden viser, om du er i front eller halter bagefter, og åbner det pågældende krydsord. Du kan slå beskederne fra under notifikationer.',
        ],
      },
    ],
  },
  {
    version: '3.0.0.2',
    date: '2026-12-08',
    notes: [],
    sections: [
      {
        title: 'På Tværs',
        items: [
          'Ledetrådsfelterne er mørkere og har mere diskrete kanter i mørk visning.',
          'Pilene til forrige og næste ord er centreret lodret i ledetrådsbjælken.',
          'Første løsning af På Tværs #3 vinder nu også en pose Haribo Vampyrer oven i de 1.000 bananer, profilrammen og banneret.',
        ],
      },
    ],
  },
  {
    version: '3.0.0.1',
    date: '2026-12-07',
    notes: [],
    sections: [
      {
        title: 'På Tværs',
        items: [
          'Ledetrådsfelterne har fået tydeligere kontrast og kanter, så de er lettere at skelne fra bogstavfelterne.',
          'Menuen henter kun den nødvendige spilstatus, så listen indlæses hurtigere og stadig vises i korrekt rækkefølge fra start.',
        ],
      },
      {
        title: 'Bananditten',
        items: ['Spin-knappen ligger nu over indsatsvalget, så det er nemmere at spille igen.'],
      },
    ],
  },
  {
    version: '3.0.0.0',
    date: '2026-12-05',
    push: {
      title: 'Velkommen til Bananbørsen',
      body: 'Snart kan du investere dine bananer og kalde tab for langsigtet strategi — se alt det nye i 3.0!',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'På Tværs: Jule Special',
        items: [
          'Et nyt krydsord med **141 juleord** er på vej. Starttidspunktet annonceres senere.',
          'Første korrekte løsning vinder **500 bananer** samt en eksklusiv juleprofilramme og et profilbanner. Øvrige løsninger giver 50 bananer.',
          '**På Tværs #3** er på vej med **156 ord og 666 bogstavfelter**. Første løsning vinder **1.000 bananer** samt en ny profilramme og et matchende banner. Øvrige løsninger giver 50 bananer.',
        ],
      },
      {
        title: 'Flere livlinier i På Tværs',
        items: [
          'Nye krydsord åbner med en kort fuldskærmsintro, hvor spillepladen bygges frem fra midten.',
          'Zoom op til **7×** i krydsordene med zoomknapperne eller to fingre.',
          'Mere plads til spillepladen: zoom og fremgang er samlet, og livlinier ligger ved den valgte ledetråd. Vinderbeskeden øverst vises kun den første uge.',
          'Spillepladen har fået roligere kanter og tydeligere feltvalg. Normaltemaet bruger blå markering, mens rigtige bogstaver forbliver grønne med et flueben.',
          'Tydeligere pile i ledetrådene. Forskudte ledetråde viser en forbindelsespil til første bogstav, når du vælger dem.',
          'Når du løser et krydsord, zoomer pladen roligt ud, hvorefter felter, ledetråde og billeder eksploderer i tilfældig rækkefølge. Den bygges op igen fra centrum i grønt og får et lysglimt, før **Du løste** eller **Du vandt!** vises med konfetti, dine præmier. Når animationen er færdig, kan du trykke hvor som helst for at lukke visningen. Gennemførte plader forbliver grønne, også når du åbner dem igen.',
          'Saldo og badge-popupper vises tidligst fem sekunder efter afslutningsanimationen. Badge-popupper venter også, til du har lukket vinderoverlayet.',
          '**Køb et bogstav:** Prisen starter på 25 bananer og stiger med 25 pr. køb, op til 250. Du kan stadig købe højst ti bogstaver pr. krydsord.',
          '**50/50:** Få to bogstaver at vælge mellem i et felt. Ét er rigtigt. Koster 25 bananer og kan bruges på højst tre felter pr. krydsord.',
          '**Er ordet rigtigt?** Tjek et udfyldt ord og få ja eller nej. Koster 15 bananer pr. bogstav i ordet.',
        ],
      },
      {
        title: 'Bananbørsen kommer!',
        intro:
          'Investér dine bananer i **24 firmaer fra Stenbygaardland**. Bananbørsens åbningsdato annonceres senere.',
        items: [
          {
            text: '**Følg dine investeringer**',
            children: [
              'Se din porteføljes værdi og afkast i både procent og bananer.',
              'Udforsk grafer over forskellige perioder, og sammenlign din udvikling med et firma.',
            ],
          },
          {
            text: '**Find dine favoritter**',
            children: [
              'Se dagens største kursbevægelser, gem favoritter, og filtrér firmaerne efter risiko.',
              'Udforsk firmaerne fra 48 timer før Bananbørsens første åbning, og få en pushbesked, når forhåndsvisningen åbner. Nedtællingen viser, hvornår handel bliver mulig.',
              'Opret kursalarmer og få en pushbesked, når en aktie rammer din valgte kurs.',
              'Nye firmaer vises med deres åbningsdato og bliver tilgængelige for handel kl. 08.00 på dagen.',
            ],
          },
          '**Hvem ejer hvad?** Udforsk andre brugeres porteføljer, og se aktionærerne i hvert firma.',
        ],
      },
      {
        title: 'Shoppen åbner 20. december',
        items: [
          'Find nye **profilrammer og bannere** fra den 20. december kl. 04.00. Indtil da kan du se udvalget og følge nedtællingen.',
          '**Åbningsudsalg:** Spar 15 % på alt til og med den 31. december.',
          'Købte rammer og bannere forsvinder fra shoppen og kan vælges på din profil.',
          'Få en pushbesked, når shoppen åbner.',
        ],
      },
      {
        title: 'Nye badges og belønninger',
        badges: [
          'shop-first-purchase',
          'profile-dresscode',
          'crossword-no-lifelines',
          'admin-gift',
          'crossword-completions',
          'market-buy',
          'market-sell',
          'market-profit',
          'market-loss',
          'market-profit-tiers',
          'market-big-loss',
          'market-paper-hands',
          'market-concentration',
          'market-companies',
          'market-holding',
          'market-magnate',
        ],
        items: [
          '**16 nye badgeserier** for aktiehandler, gennemførte krydsord, shopkøb, profil-look og bananer fra admin.',
          'Se alle de nye badge-motiver herunder. Tryk på et badge for at se krav og belønninger for hvert niveau.',
          '**Uden støttehjul:** Løs en På Tværs uden livlinier. Automatisk morgenhjælp er tilladt. Allerede gennemførte På Tværs #1 tæller ikke.',
          '**Opdaterede badgepræmier:** Point og bananbelønninger er justeret. Allerede optjente point og udbetalte bananer bevares.',
        ],
      },
      {
        title: 'Bedre overblik',
        items: [
          'Ny indlæsning med Emil ved appstart og en diskret animation inde i appen. Krydsord viser ikke længere en lukket-side, mens de hentes.',
          'Bedre gendannelse efter inaktivitet: appen kontrollerer også ved genoptagelse og tilbyder genåbning, hvis opstarten går i stå.',
          'Normaltemaet har fået et roligere **blåt look** i både lys og mørk visning. Appikonet beholder sin gule baggrund.',
          '**Lykkehjulet:** Du får automatisk to spins den 24. og 31. december. Dagsstreaken tæller stadig kun én gang pr. dag.',
          'Mere plads på hovedsiderne med enklere overskrifter. Spilmenuen bruger nu de korte navne **Daglige** og **Jul**.',
          'Tilbagepilen står nu ved siden af overskriften inde i spillene. I Bananjack ligger **Spil næste hånd** over indsatserne.',
          '**Daglige og Casino:** Lavere spilkort med mindre grafik ved siden af titel, status og spiloplysninger giver mindre scroll på mobilen.',
          '**Stickers:** Profilbobler viser, hvem der har sat stickeren op — både på listekortene og i kortets popup. Op til tre billeder vises, efterfulgt af antallet af øvrige deltagere.',
          '**På Tværs:** Live spil, planlagte åbninger og nye vindere er samlet øverst. Find dine gennemførte og ældre krydsord på hver sin underside.',
          '**Badges:** Søg på navn og beskrivelse, brug kategorier på både opnåede og manglende badges, og sortér efter næste niveau.',
          '**Handelshistorik:** Filtrér på firma, køb/salg og dato. Handlerne er opdelt efter dag med links til firmaerne.',
          '**Aktive filtre:** Fjern enkelte filtre eller nulstil alle i sticker- og firmaoversigterne.',
          '**Ny på Bananbørsen?** En kort introduktion hjælper dig i gang. Tomme porteføljer, favoritter, kursalarmer og handelshistorik viser vejen til næste skridt.',
          '**Dit profil-look:** Prøv ramme og banner sammen, før du gemmer. Vælg et nyt shopkøb med **Brug nu**.',
          '**Din aktivitet:** Filtrér på ulæste beskeder og beskedtype, med beskederne samlet efter dato.',
          'Roligere indlæsning med pladsholdere i oversigterne.',
          '**Casino:** Når dagens casinosaldo er brugt, får du en pausebesked efter rundens resultat — først når kortene eller hjulene er færdige.',
          'Manglende badges er nu opdelt i **kategorier**.',
          'Dine fysiske præmier og deres udleveringsstatus er samlet under **Mine præmier**.',
        ],
      },
    ],
  },
  {
    version: '2.10.2.1',
    date: '2026-12-02',
    notes: [],
    sections: [
      {
        title: 'Mere plads til julen',
        items: [
          '**Julekalender:** Mere plads til kalenderen med knapper i to kompakte rækker.',
          '**Pakkeleg:** Det tomme gavebord skjules under stjælefasen, så der er mere plads til spillerne og deres gaver.',
        ],
      },
    ],
  },
  {
    version: '2.10.2.0',
    date: '2026-12-01',
    notes: [],
    sections: [
      {
        title: 'Livlinier i På Tværs',
        items: [
          {
            text: '**På Tværs:** Stjæl et bogstav fra en ven i op til tre felter pr. krydsord. Bogstavet kan være forkert, og vennen får besked.',
            children: [
              '**På Tværs:** Køb af bogstaver og Stjæl fra en ven er samlet under Livlinier. Se det valgte felt og felterne omkring det, før du vælger hjælp.',
            ],
          },
        ],
      },
      {
        title: 'Følg spillet',
        items: [
          '**På Tværs:** Ranglisten viser fortsat udfyldte ord og bogstaver, når de daglige rigtige svar vises.',
          '**Pakkeleg:** Historikken viser nu datoen for hver gave, der bliver taget eller stjålet.',
        ],
      },
    ],
  },
  {
    version: '2.10.1.5',
    date: '2026-11-27',
    notes: [],
    sections: [
      {
        title: 'Zoom i På Tværs',
        items: [
          '**På Tværs:** Zoom op til 5× med zoomknapperne eller to fingre på selve krydsordet.',
        ],
      },
    ],
  },
  {
    version: '2.10.1.4',
    date: '2026-11-27',
    notes: [],
    sections: [
      {
        title: 'Nyt i pakkelegen',
        items: [
          '**9 nye badges** til pakkelegen — for seksere, gavetyverier og julemirakler.',
          'Se dine seksere, stjålne og mistede gaver i din egen spillerboks.',
        ],
      },
      {
        title: 'Dagens terningeslag',
        items: [
          {
            text: 'Se, hvor mange af dagens tre slag hver spiller har brugt.',
            children: ['Få en påmindelse **kl. 20.00**, hvis du stadig har terningeslag tilbage.'],
          },
        ],
      },
    ],
  },
  {
    version: '2.10.1.3',
    date: '2026-11-25',
    notes: [],
    sections: [
      {
        title: 'Bananjack på mobilen',
        items: [
          '**Bananjack fylder mindre på mobilen:** kompakt resultatbesked og casinotal samt Split, Fordobl, Træk kort og Stå på én række.',
        ],
      },
      {
        title: 'Beskeder om kommentarer',
        items: [
          'Du får nu også besked om nye kommentarer på stickers, du tidligere har kommenteret. Tags og kommentarer på dine egne stickers giver fortsat besked uden dubletter.',
        ],
      },
    ],
  },
  {
    version: '2.10.1.2',
    date: '2026-11-25',
    notes: [],
    sections: [
      {
        title: 'Vinderpræmier og profilpynt',
        items: [
          '**På Tværs #2** får en eksklusiv profilramme og et banner som vinderpræmier sammen med 1.000 bananer. Rammen vises i menuen, og spilkortet skifter til normalt layout ved åbning.',
          'Din eneste profilramme eller dit eneste banner vælges automatisk. Du kan stadig vælge det fra.',
        ],
      },
      {
        title: 'Spilmenu og stickerkort',
        items: [
          'Øvrige spil sorteres efter status. Åbne spil uden en vinder markeres med **LIVE**.',
          'Grupperede stickers på kortet viser nu også **Emil-ikonet**.',
        ],
      },
    ],
  },
  {
    version: '2.10.1.1',
    date: '2026-11-25',
    notes: [],
    sections: [
      {
        title: 'Billeder fra mobilen',
        items: [
          '**Mere sikker billedupload:** Prøv fejlede uploads igen. Stickeren kan først sendes, når de valgte filer er uploadet eller fjernet. Bedre håndtering af kamerafotos på mobilen.',
        ],
      },
      {
        title: 'På Tværs',
        items: [
          'Lukknapperne er centreret i blandt andet krydsordets rangliste, information og billedvisning.',
          'Rettede ledetråde i **På Tværs #2**.',
        ],
      },
      {
        title: 'Hvad er nyt',
        items: [
          'Hotfixes kan stadig læses under **Hvad er nyt**, men åbner ikke længere en automatisk pop-up.',
        ],
      },
    ],
  },
  {
    version: '2.10.1.0',
    date: '2026-11-24',
    notes: [],
    sections: [
      {
        title: 'På Tværs #2 er på vej',
        items: [
          '**På Tværs #2** er på vej! Find det nederst under Øvrige spil. Denne gang bliver det større.',
        ],
      },
      {
        title: 'Hjælp i krydsordet',
        items: [
          '**På Tværs:** Korrekte felter låses grønt ved det daglige tjek. Forkerte felter bliver røde, indtil du retter eller sletter bogstavet.',
          '**Fra På Tværs:** Doomsday Special kan du købe op til ti bogstaver pr. krydsord. Prisen starter på 50 bananer og stiger med 50 pr. køb til 500. Pris og grænse nulstilles for hvert krydsord. Købte bogstaver følger din bruger på alle enheder.',
        ],
      },
    ],
  },
  {
    version: '2.10.0',
    date: '2026-11-23',
    notes: [],
    sections: [
      {
        title: 'Hjælp og præmier i På Tværs',
        items: [
          '**På Tværs #1:** Hjælpen starter tirsdag den 24. november kl. 04.00. Korrekte bogstaver markeres grønt og tjekkes igen hver dag kl. 04.',
          'Vinderen af På Tværs #1 får også en eksklusiv profilramme og et profilbanner i guld og grønt.',
          '**På Tværs:** Doomsday Special — første korrekte løsning vinder 500 bananer, en eksklusiv badge, en profilramme og et profilbanner. Alle øvrige får 50 bananer for at gennemføre.',
        ],
      },
      {
        title: 'Profilbannere',
        items: [
          'Vælg dine profilbannere i indstillingerne og vis dem på din profil og i brugerlisten.',
        ],
      },
      {
        title: 'Små forbedringer',
        items: [
          'Forbedret pasform på profilrammer. Lykkehjulets gevinst vises først i saldoen, når hjulet er færdigt.',
        ],
      },
    ],
  },
  {
    version: '2.9.7',
    date: '2026-11-22',
    notes: [],
    sections: [
      {
        title: 'Daglig hjælp i krydsordet',
        items: ['**Kryds & tværs:** Første hjælp starter onsdag den 25. november kl. 04.00'],
      },
    ],
  },
  {
    version: '2.9.6',
    date: '2026-11-21',
    notes: [],
    sections: [
      {
        title: 'Flere julepræmier',
        items: [
          {
            text: '**Flere julepræmier:** Nye fysiske præmier i pakkelegen og julekalenderen',
            children: ['**Opdateret præmieoversigt:** Se, hvad du kan finde i julekalenderen'],
          },
        ],
      },
      {
        title: 'Daglig hjælp i krydsordet',
        items: ['**Kryds & tværs:** Første hjælp starter mandag den 23. november kl. 04.00'],
      },
      {
        title: 'Forbedringer',
        items: ['Mindre rettelser og forbedringer'],
      },
    ],
  },
  {
    version: '2.9.5',
    date: '2026-11-20',
    notes: [],
    sections: [
      {
        title: 'Forbedringer',
        items: ['Mindre rettelser og forbedringer'],
      },
    ],
  },
  {
    version: '2.9.4',
    date: '2026-11-20',
    notes: [],
    sections: [
      {
        title: 'Mere effektiv datahentning',
        items: [
          'Optimeret datahentning og færre unødvendige databasekald i spil, ratings og bananlager',
        ],
      },
    ],
  },
  {
    version: '2.9.3',
    date: '2026-11-20',
    notes: [],
    sections: [
      {
        title: 'Mere plads til krydsordet',
        items: [
          '**Kryds & tværs:** Tofingerzoom er begrænset til krydsordet, og zoomknapperne vælger faste zoomniveauer',
          '**Mere plads til krydsordet:** Hjælpen findes nu bag infoknappen ved ranglisten, og vinderbanneret vises først, når nogen har vundet',
        ],
      },
    ],
  },
  {
    version: '2.9.2',
    date: '2026-11-20',
    notes: [],
    sections: [
      {
        title: 'Påmindelser om spillene',
        items: ['Forbedret planlægning af påmindelser om Kryds & tværs og kommende julespil'],
      },
    ],
  },
  {
    version: '2.9.1',
    date: '2026-11-20',
    notes: [],
    sections: [
      {
        title: 'Dagens bokse på iOS',
        items: [
          '**Dagens bokse:** Rettet spejlvendte spørgsmålstegn og overlap på åbnede bokse i iOS. Rettelsen gælder også dine allerede åbnede bokse',
        ],
      },
      {
        title: 'Mere pakkeleg',
        items: [
          '**Pakkeleg:** Nu tre slag om dagen gennem hele spillet – også når du stjæler',
          '**Seks nye gaveindpakninger:** svømmefødder, snorkel og briller, cykelhjul, cykelhjelm, løbesolbriller og en bil',
          'Profilrammegaven i pakkelegen giver nu også **50 bananer**. Præmiefordelingen er desuden justeret',
        ],
      },
      {
        title: 'Appopdateringer',
        items: ['Hotfix-opdateringer sender fremover ingen opdateringspush'],
      },
    ],
  },
  {
    version: '2.9',
    date: '2026-11-18',
    push: {
      title: '🍌 Wordle er landet!',
      body: 'Gæt dagens ord og vind bananer.',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'Dagens Wordle',
        items: [
          {
            text: '**Dagens Wordle:** Ét ord, fem bogstaver og seks forsøg. Måske en reference? Vind op til 50 bananer hver dag',
            children: [
              '**Nye Wordlebadges:** Gå efter sejre, stimer og ren clairvoyance. Se også din Wordle-statistik på profilen',
            ],
          },
        ],
      },
      {
        title: 'Navigation og din aktivitet',
        items: [
          '**Mere enkel navigation:** Skift mellem kort og liste under Udforsk. Filtrér på personer og lande, og vend tilbage til samme sted',
          '**Din aktivitet samlet:** Find dine personlige beskeder i den nye aktivitetsoversigt på profilen',
          '**Appen i dine indstillinger:** Find både Hvad er nyt og muligheden for at installere appen samme sted',
        ],
      },
      {
        title: 'Jul og pakkeleg',
        items: [
          '**Mere pakkeleg:** Tre gaver pr. deltager og tre slag dagligt, indtil bordet er tømt. Derefter to slag. Gavegrådig kræver nu mindst fem gaver ved afslutningen',
          '**Hold øje med julelysene:** Julespil lyser op, når der er noget nyt at prøve. Du får også beskeder om tilmelding, spilstart og kalenderåbning',
        ],
      },
      {
        title: 'Stickers og vinderpræmier',
        items: [
          '**Nye stickerbelønninger:** Din første sticker i hvert land giver fuld belønning. De næste giver 250 bananer plus en eventuel forbedring af din distancerekord i landet. Tidligere belønninger genberegnes også, men saldoen kommer aldrig under nul',
          '**En ekstra vinderpræmie:** Første korrekte løsning af Kryds & tværs #1 vinder nu også en RTA-kop oven i 1.000 bananer og vinderbadgen',
        ],
      },
      {
        title: 'Forbedringer',
        items: ['Mindre fejlrettelser og forbedringer af brugeroplevelsen'],
      },
    ],
  },
  {
    version: '2.8',
    date: '2026-11-16',
    push: {
      title: '🖼️ Profilrammer og nyt i shoppen',
      body: 'Prøv otte profilrammer i shoppen, vælg dine egne i indstillingerne, og se nyhederne i Bananjack og pakkelegen.',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'Profilrammer og shoppen',
        items: [
          {
            text: '**Profilrammer:** Vælg mellem dine ejede rammer i indstillingerne, og giv dit profilbillede et personligt udtryk',
            children: [
              '**Kig indenfor i shoppen:** Forhåndsvis otte forskellige profilrammer på dit eget profilbillede. Køb åbner senere',
            ],
          },
        ],
      },
      {
        title: 'Mere autentisk Bananjack',
        items: [
          '**Mere autentisk Bananjack:** Efter utallige klager fra Hr. Norsk fortsætter kortbunken nu mellem dine runder og blandes igen, når mindst 75 % af kortene er brugt',
        ],
      },
      {
        title: 'Gaver og krydsordsbeskeder',
        items: [
          '**Flere gaver i pakkelegen:** Der er nu 2,5 gave pr. deltager, rundet op. Pakkelegs Champ 2026 giver desuden fire point',
          '**Flere beskeder om krydsordet:** Få besked, når starten bliver annonceret, 24 timer og én time før åbning, ved åbning og når vinderen er fundet',
        ],
      },
      {
        title: 'Profil og forbedringer',
        items: [
          'Roulette-statistikken på profilen har fået sit eget rouletteikon',
          'Mindre fejlrettelser og forbedringer af brugeroplevelsen',
        ],
      },
    ],
  },
  {
    version: '2.7.1',
    date: '2026-11-15',
    push: {
      title: '🎡 Lille rouletteopdatering',
      body: 'Roulettevisningen er blevet mere enkel og overskuelig.',
      url: '/spil/roulette',
    },
    notes: [],
    sections: [
      {
        title: 'Enklere roulette',
        items: ['En mere enkel roulettevisning uden hjælpeteksten under rundestatussen'],
      },
    ],
  },
  {
    version: '2.7',
    date: '2026-11-15',
    push: {
      title: '🎡 Roulette er nu live!',
      body: 'Spil ved det fælles roulettebord, gå efter syv nye badges, og se hvem der har lagt indsatser.',
      url: '/spil/roulette',
    },
    notes: [],
    sections: [
      {
        title: 'Roulette er åbnet',
        items: [
          {
            text: '**Roulette er åbnet i casinoet:** Alle spiller på samme hjul med en ny runde hvert halve minut',
            children: [
              'Du har 20 sekunder til indsatser. Vælg jetoner på 5, 10, 25 eller **50 bananer** og spil på tal, farver, dusiner og kolonner – også grøn, der dækker både 0 og 00',
              'Se spillernes profilbilleder på deres felter og de seneste ti resultater under hjulet. Roulette har også egne lydeffekter, som kan slås fra',
            ],
          },
        ],
      },
      {
        title: 'Badges og casinogrænse',
        items: [
          '**Syv nye roulettebadges** med egne 3D-ikoner, point og bananbelønninger. Din profil har også fået roulettestatistik',
          'Den fælles casinogrænse gælder også roulette: højst **300 bananer** i nettotab om dagen på tværs af spillene',
        ],
      },
      {
        title: 'Krydsord og forbedringer',
        items: [
          'Vinderpræmien i Kryds & tværs #1 er hævet til **1.000 bananer**',
          'Mindre fejlrettelser og forbedringer af brugeroplevelsen',
        ],
      },
    ],
  },
  {
    version: '2.6',
    date: '2026-11-14',
    push: {
      title: '🧩 Kryds & tværs er på vej!',
      body: 'Find det nye ordspil under Øvrige. Første korrekte løsning vinder 500 bananer og en særlig badge, når spillet åbner.',
      url: '/spil/oevrige',
    },
    notes: [],
    sections: [
      {
        title: 'Kryds & tværs #1',
        items: [
          {
            text: '**Ny fane under Spil:** Øvrige – her finder du Kryds & tværs #1 med 104 ord og billedledetråde',
            children: [
              'Krydsordet åbner på et fælles tidspunkt. De sidste **48 timer** tæller menuen ned til start',
              'Første korrekte løsning vinder **500 bananer** og en særlig vinderbadge. Alle andre kan stadig løse krydsordet',
            ],
          },
        ],
      },
      {
        title: 'Fremgang og daglig hjælp',
        items: [
          'Følg deltagernes fremgang på krydsordets rangliste. Efter åbningsdagen og én hel ekstra dag får du dagligt hjælp **kl. 04** med grønne markeringer af korrekte bogstaver',
        ],
      },
      {
        title: 'Profiler og julepræmier',
        items: [
          'Bananditten har fået et statistikpanel på profiler med spins, gevinster, jackpots, bedste gevinststime og nettoresultat',
          'Julekalenderen får en illustreret præmieoversigt ved første besøg, som du også selv kan åbne igen',
        ],
      },
      {
        title: 'Forbedringer',
        items: ['Mindre fejlrettelser og forbedringer af brugeroplevelsen'],
      },
    ],
  },
  {
    version: '2.5.3',
    date: '2026-11-13',
    push: {
      title: '🗺️ Opdatering til dagens byspil',
      body: 'Vi har forbedret indlæsningen af luftfotoet i Emil er faret vild.',
      url: '/spil/byen',
    },
    notes: [],
    sections: [
      {
        title: 'Emil er faret vild',
        items: [
          'Mere stabil indlæsning af luftfotoet i Emil er faret vild – med en reserveadresse og bedre håndtering af billedcachen',
        ],
      },
    ],
  },
  {
    version: '2.5.2',
    date: '2026-11-11',
    push: {
      title: '🎄 Julespillene har fået deres egen fane',
      body: 'Find Pakkeleg og Dagens bokse under Julespil. Julekalenderen dukker op 24. november.',
      url: '/spil/jul',
    },
    notes: [],
    sections: [
      {
        title: 'Julespillene samlet',
        items: [
          'Julespillene har fået deres egen fane under Spil – også når der kun er previews eller gaver, der venter på at blive åbnet',
        ],
      },
    ],
  },
  {
    version: '2.5.1',
    date: '2026-11-11',
    push: {
      title: '👑 Pakkelegs Champ 2026',
      body: 'Pakkelegen får én samlet vinder. Flest gaver afgør det – se de nye Champ-regler i Hvad er nyt.',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'Pakkelegs Champ 2026',
        items: [
          '**Pakkelegs Champ 2026 går til årets vinder:** flest gaver, derefter flest bananer i gaverne og til sidst først nået det endelige gaveantal',
        ],
      },
    ],
  },
  {
    version: '2.5',
    date: '2026-11-10',
    push: {
      title: '🎄 Julehyggen er på vej!',
      body: 'Pakkeleg, fysiske præmier og nye badges! Tilmeldingen åbner 20. november. Se alle nyhederne i appen.',
      url: '/nyheder',
    },
    notes: [],
    sections: [
      {
        title: 'Pakkelegen er på vej',
        items: [
          {
            text: 'Pakkelegen er på vej! Tilmeld dig 20.–26. november for 100 bananer. Vi starter 27. november **kl. 04**.00',
            children: [
              '**To terningeslag om dagen** – slå en sekser, tag en gave fra bordet, eller stjæl fra de andre',
              'Kæmp om bananer, fysiske præmier og en eksklusiv juleprofilramme. Spillet slutter på et hemmeligt tidspunkt mellem jul og nytår, og du har derefter **14 dage** til at åbne dine gaver',
            ],
          },
        ],
      },
      {
        title: 'Nye pakkelegsbadges',
        items: ['**Fire nye pakkelegsbadges:** Røvrendt, Seksersekspert, Gavegrådig og Pakkebaron'],
      },
      {
        title: 'Julekalender og præmier',
        items: [
          'Julekalenderen dukker op under Spil **24. november kl. 04.00**. Første låge åbner 1. december kl. 04.00',
          '**Flere fysiske julepræmier:** blandt andet Mix Max, Faxe Kondi, drikkedunke og træstammer',
        ],
      },
      {
        title: 'Bananjack',
        items: ['**Bananjack:** Du kan nu også fordoble en startindsats på 50 bananer til 100'],
      },
    ],
  },
  {
    version: '2.4',
    date: '2026-11-09',
    push: {
      title: '🎁 Et nyt julespil er på vej!',
      body: 'Se Dagens bokse under Spil. Det åbner 20. november kl. 04.00. Roulette er også på vej.',
      url: '/spil',
    },
    notes: [],
    sections: [
      {
        title: 'Julekalender og Dagens bokse',
        items: [
          'Julekalenderen vises fra 20. november og åbner 1. december **kl. 04**.00',
          'Dagens bokse kan ses under Spil allerede nu – spillet åbner 20. november **kl. 04**.00',
        ],
      },
      {
        title: 'Nye julebadges',
        items: ['**Fire nye julebadges:** Hattrick, Nisseinvasion, Triple Miv og Den gyldne trio'],
      },
      {
        title: 'Roulette er på vej',
        items: ['Roulette er på vej – se det kommende fælles bord i casino-menuen'],
      },
      {
        title: 'Navigation og layout',
        items: [
          {
            text: 'Bundmenuen har fået sin egen faste plads og dækker ikke længere sidens indhold',
            children: ['Mindre fejlrettelser og forbedringer i appens layout'],
          },
        ],
      },
    ],
  },
  {
    version: '2.3.1',
    date: '2026-11-07',
    push: {
      title: '🎰 Bananditten er landet!',
      body: 'Prøv casinoets nye spilleautomat, og optjen fem nye badges.',
      url: '/spil/bananditten',
    },
    notes: [],
    sections: [
      {
        title: 'Bananditten er landet',
        items: [
          {
            text: 'Bananditten er åben! Spin for 5–25 bananer, og jagt jackpotten på **100×**',
            children: ['**Fem nye Bananditten-badges** samt lyd på spin og gevinster'],
          },
        ],
      },
      {
        title: 'Fælles casinogrænse',
        items: [
          'Fælles daglig tabsgrænse på **300 bananer** netto i casinoet – gevinster giver plads igen',
        ],
      },
      {
        title: 'Nyt i navigationen',
        items: [
          '**Brugere & rangliste** har fået sin egen fane i bundmenuen',
          'Ny **Shop-fane** – her kan du snart bruge dine optjente bananer',
          'Se de nye funktioner i **Hvad er nyt**, første gang du åbner en ny version',
        ],
      },
      {
        title: 'Forbedringer',
        items: ['Små fejlrettelser og forbedringer i appen'],
      },
    ],
  },
  {
    version: '2.3',
    date: '2026-11-05',
    push: {
      title: '🎉 Bananjack er landet!',
      body: 'Casinoet er åbent! Prøv Bananjack, vind bananer og optjen nye badges.',
      url: '/spil/casino',
    },
    notes: [],
    sections: [
      {
        title: 'Bananjack og casinoet',
        items: [
          'Bananjack er åbent i casinoet med **otte badges** og banangevinster',
          'Bananjack har fået kortlyde, der følger uddelingen, og en lydknap',
          'Bananditten vises som Kommer snart i casinoet',
        ],
      },
      {
        title: 'Notifikationer og badges',
        items: [
          'Få en mobilnotifikation, når en ny version af appen udgives',
          'Vælg **Appopdateringer** til eller fra under Notifikationer',
          'Badge-push springes over på enheder, hvor appen er åben',
          'Lukkede badge-popups huskes også ved netværksfejl og genåbning af appen',
        ],
      },
      {
        title: 'Nye motiver',
        items: [
          'Lykkehjulets baggrund følger nu lyst og mørkt tema',
          'Bananformue-badgen har fået et nyt motiv uden Emil',
        ],
      },
    ],
  },
  {
    version: '2.2',
    date: '2026-10-31',
    notes: [],
    sections: [
      {
        title: 'Daglige spil og bananer',
        items: [
          {
            text: '**Daglige spil:** Gæt dagens by, og drej lykkehjulet',
            children: [
              'Optjen bananer fra stickers, badges og daglige spil',
              'Se dit voksende bananlager og dine seneste bevægelser',
            ],
          },
        ],
      },
      {
        title: 'Rangliste og badges',
        items: [
          'Sammenlign badges, point, bananer og stickers på ranglisten',
          'Nye badgeikoner og opdaterede navne',
        ],
      },
      {
        title: 'Casinoet er på vej',
        items: ['Casino-fanen er klar – Bananjack kommer snart'],
      },
    ],
  },
  {
    version: '2.1',
    date: '2026-10-26',
    notes: [],
    sections: [
      {
        title: 'Din profil',
        items: ['Vælg dit navn under »Mig«, og upload et profilbillede'],
      },
      {
        title: 'Kommentarer og likes',
        items: [
          'Kommentér stickers, svar hinanden og tag med @',
          'Giv 👍 til stickers (1–5) og til kommentarer',
        ],
      },
      {
        title: 'Dine notifikationer',
        items: [
          {
            text: 'Få besked, når nogen tagger dig, svarer dig eller kommenterer din sticker',
            children: ['Vælg selv hvilke notifikationer du vil have 🔔'],
          },
        ],
      },
      {
        title: 'Badges og levels',
        items: [
          {
            text: 'Nye badges og level op med konfetti 🎉',
            children: ['Nye 3D-badges, og flere har fået nye navne'],
          },
        ],
      },
    ],
  },
  {
    version: '2.0',
    date: '2026-10-25',
    notes: [],
    sections: [
      {
        title: 'Stickers og Emils rejse',
        items: [
          'Tilføj selv en sticker med + knappen',
          'Nye stickers dukker op af sig selv',
          'Del en sticker med dine venner',
          'Se **Emils rejse** som animation på kortet',
          'Få besked, når Emil lander et nyt sted 🔔',
        ],
      },
      {
        title: 'Profiler og lande',
        items: [
          'Profiler med badges og levels – tryk på et navn',
          'Verdenskort over alle lande Emil har været i',
        ],
      },
      {
        title: 'Appen på telefonen',
        items: ['**Installer appen** på din telefon'],
      },
      {
        title: 'Årstidernes temaer',
        items: ['Halloween-, jule- og påsketema 🎃🎄🐣'],
      },
    ],
  },
  {
    version: '1.0.1',
    date: '2026-10-23',
    notes: [],
    sections: [
      {
        title: 'Opdater kort og liste',
        items: ['**Opdater-knap** på kortet og listen'],
      },
    ],
  },
  {
    version: '1.0',
    date: '2026-10-22',
    notes: [],
    sections: [
      {
        title: 'Stenbygaard Stickers er i luften',
        items: [
          {
            text: '**Kort og liste** over alle Stenbygaard-stickers',
            children: ['Billeder og video af hver sticker', 'Giv stjerner til dine favoritter ⭐'],
          },
        ],
      },
    ],
  },
]
