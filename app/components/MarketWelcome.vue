<script setup lang="ts">
const seen = useState<boolean | null>('market-welcome-seen', () => null)
const key = 'stenbygaard-market-welcome-v1'
onMounted(() => {
  if (seen.value !== null) return
  try {
    seen.value = localStorage.getItem(key) === '1'
  } catch {
    seen.value = false
  }
})
function dismiss() {
  seen.value = true
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* Still dismiss for this visit. */
  }
}
</script>
<template>
  <section
    v-if="seen === false"
    class="market-card market-welcome"
    aria-labelledby="market-welcome-title"
  >
    <h2 id="market-welcome-title">Velkommen til Bananbørsen</h2>
    <p>Start med at udforske firmaerne og gem dine favoritter med stjernen.</p>
    <ul>
      <li><b>Risiko:</b> Lav, mellem og høj angiver udsvingene. Alle aktier kan stige og falde.</li>
      <li><b>Handel kl. 08–20:</b> Køb hele aktier med bananer, når børsen er åben.</li>
      <li>
        <b>Gebyr:</b> Køb er gebyrfri. Ved salg betaler du 5 % af en positiv gevinst. Saldo efter
        køb og udbetaling efter salg rundes ned til hele bananer.
      </li>
      <li>
        <b>Kursalarmer:</b> Brug klokken på et firma for at få en pushbesked ved din valgte kurs.
      </li>
    </ul>
    <p>Du kan altid læse reglerne igen via infoikonet ved fanerne.</p>
    <button
      class="btn"
      type="button"
      @click="dismiss"
    >
      Forstået
    </button>
  </section>
</template>
<style scoped>
p,
li {
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}
ul {
  padding-left: 20px;
}
li + li {
  margin-top: 8px;
}
b {
  color: var(--text);
}
button {
  min-height: 44px;
}
</style>
