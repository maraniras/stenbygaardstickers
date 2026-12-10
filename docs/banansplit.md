# Bananasplit · 3.1

Første spilbare version, endnu ikke udgivet. Navnet er Bananasplit.

- Samlet indsats 15/30/45 bananer, fordelt ligeligt på tre uafhængige skåle.
- To skjulte toppingvalg pr. trin: ét godt og ét råddent, uniformt servertræk.
- God topping øger værdien til gulv(indsats pr. skål × 1,9^trin). Rådden topping taber kun den pågældende skål.
- Skålen kan indløses efter første gode topping. Fem gode toppings indløses automatisk. Maksimal samlet udbetaling 1.113 bananer inkl. indsats.
- RTP ved indløsning efter første gode topping er 90–95% afhængigt af indsatsen og nedrundingen. Fortsat spil giver lavere forventet tilbagebetaling (ca. 77,4% efter fem trin, lidt mindre ved afrunding). Der er ikke én fast RTP på 95% for hele spillet. Tallene er foreløbige til test.
- Samme casinosaldo og fælles daglige nettotabsgrænse som de øvrige casinospil. Uafsluttede skåles oprindelige indsatser reserveres, også på tværs af reset kl. 04.
- Spil og kommende toppings gemmes privat i økonomiens spildata. Kun aktuelt resultat returneres til klienten. Ingen klientberegnede gevinster accepteres.
- Runde-id og revisionsnummer beskytter mod dobbelttryk og samtidige enheder. Afbrudte POST-svar genfindes med GET, aldrig automatisk gentagelse af et pengevalg.
- Toppingresultatet vises før saldo og badge-popupper frigives. Kasinoets pausedialog kan først komme efter sidste afsluttede skål.

Seks badges med nye 3D-motiver er inkluderet; se x144–149 i badges.md. Spillyde afspilles efter brugerens tryk og ved synlige resultater; lydvalget gemmes lokalt. Profilen viser afsluttede runder, indsatser, udbetalinger, netto uden badgebonusser og største gevinst. Ældre manglende beløb opfindes ikke. Den tidligere konceptskitse i spil-ideer.md er historik; ovenstående beskriver den aktuelle implementering.

Åbning styres i Admin → Casino. Uden dato eller før åbningen vises Kommer snart og en eventuel nedtælling. GET og POST til spillet er låst indtil åbning. Efter åbningen kan datoen ikke ændres. Ved gemning på drift planlægges en push til alle med beskeder slået til; flyttede/fjernede åbningstider annullerer forældede callbacks. Lokal og preview sender ingen pushes.
