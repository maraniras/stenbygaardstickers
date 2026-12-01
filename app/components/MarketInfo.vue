<script setup lang="ts">
const open = ref(false)
</script>
<template>
  <button
    class="market-info-button"
    type="button"
    aria-label="Sådan fungerer aktiemarkedet"
    @click="open = true"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
      />
      <path d="M12 11v6M12 7h.01" />
    </svg>
  </button>
  <AppDialog
    v-if="open"
    label="Sådan fungerer aktiemarkedet"
    @close="open = false"
  >
    <section class="market-info">
      <header>
        <h2>Sådan fungerer det</h2>
        <AppCloseButton @click="open = false" />
      </header>
      <dl>
        <dt>Åbent kl. 08–20</dt>
        <dd>
          Du kan handle hver dag i dansk tid. Om natten står kurserne stille. Ved åbningen kan der
          komme et kursryk.
        </dd>
        <dt>Køb med bananer</dt>
        <dd>
          Du køber hele aktier til kursen med decimaler. Efter købet rundes din resterende
          banansaldo ned til hele bananer. Køb er gebyrfri.
        </dd>
        <dt>Når du sælger</dt>
        <dd>
          Du betaler 5 % af en positiv realiseret gevinst. De ældste aktier sælges først.
          Udbetalingen rundes ned til hele bananer.
        </dd>
        <dt>Risiko</dt>
        <dd>
          Lav, mellem og høj beskriver størrelsen af de forventede udsving. Alle firmaer kan stige
          og falde.
        </dd>
        <dt>Portefølje og afkast</dt>
        <dd>
          Porteføljeværdien er dine aktiers aktuelle værdi. Afkastgrafen viser investeringernes
          udvikling: køb og salg giver ikke kunstige hop. Gebyrer og afrunding indgår i afkastet.
        </dd>
        <dt>Dagens bevægelser</dt>
        <dd>
          Viser ændringen fra sidste lukkekurs, inklusive dagens åbningsryk. Mens markedet er
          lukket, vises den senest afsluttede handelsdag.
        </dd>
        <dt>Kursalarmer</dt>
        <dd>
          Åbn et firma og vælg en kurs. Vi vælger automatisk over eller under ud fra den aktuelle
          kurs. Når grænsen nås, får du en pushbesked, og alarmen slettes. Du kan have 20 alarmer ad
          gangen. Uden aktivitet kan der gå cirka 15 minutter, før beskeden sendes.
        </dd>
        <dt>Første åbning</dt>
        <dd>
          Når startdatoen sættes, kommer der en besked. Du får også en påmindelse én dag og én time
          før samt ved åbningen, hvis notifikationstypen er slået til.
        </dd>
      </dl>
      <NuxtLink
        to="/notifikationer"
        @click="open = false"
        >Indstillinger for notifikationer →</NuxtLink
      >
    </section>
  </AppDialog>
</template>
<style scoped>
.market-info-button {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface);
  color: var(--muted);
  cursor: pointer;
}
.market-info-button svg {
  width: 22px;
  height: 22px;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}
.market-info {
  padding: 22px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
h2 {
  margin: 0;
  font-size: 21px;
}
dt {
  font-weight: 750;
  margin-top: 20px;
}
dd {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.65;
}
a {
  display: inline-block;
  min-height: 44px;
  align-content: center;
  color: var(--text);
  font-size: 13px;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
</style>
