<script setup lang="ts">
const props = defineProps<{ opensAt?: string | null; demo?: boolean }>()
const clock = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (clock.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const open = computed(
  () => !props.demo && !!props.opensAt && Date.parse(props.opensAt) <= clock.value,
)
</script>
<template>
  <div
    class="market-opening"
    role="status"
  >
    <b>{{ demo ? 'Lokal demo' : open ? 'Markedet er åbent' : 'Forhåndsvisning' }}</b
    ><span v-if="demo">Eksempelkurser og en demoportefølje. Ingen rigtige handler.</span
    ><span v-else-if="opensAt && Date.parse(opensAt) > Date.now()"
      >Planlagt åbning
      {{
        new Date(opensAt).toLocaleString('da-DK', {
          timeZone: 'Europe/Copenhagen',
          dateStyle: 'long',
          timeStyle: 'short',
        })
      }}
      dansk tid.</span
    ><span v-else-if="open">Du kan nu købe og sælge aktier.</span
    ><span v-else>Handel er ikke åbnet endnu. Åbningstidspunktet kommer her.</span>
  </div>
</template>
<style scoped>
.market-opening {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 9px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  padding: 12px 14px;
  background: var(--surface);
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 18px;
}
.market-opening b {
  color: var(--text);
}
</style>
