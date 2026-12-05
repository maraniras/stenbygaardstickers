<script setup lang="ts">
import { featureForPath, FEATURES } from '../../shared/utils/features'
const route = useRoute(),
  features = useFeatures()
const id = computed(() => featureForPath(route.path))
const status = computed(() => (id.value ? features.state(id.value) : undefined))
const blocked = computed(() => !!id.value && (!features.config.value || !status.value?.open))
const title = computed(() => FEATURES.find((f) => f.id === id.value)?.label ?? '')
</script>
<template>
  <section
    v-if="blocked && !features.config.value && !features.error.value"
    class="feature-gate"
  >
    <AppLoading label="Henter indhold…" />
  </section>
  <section
    v-else-if="blocked"
    class="feature-gate"
    role="status"
  >
    <h1>{{ title }}</h1>
    <p v-if="!features.config.value">
      {{ features.error.value ? 'Status kunne ikke hentes.' : 'Henter status…' }}
    </p>
    <template v-else
      ><h2>
        {{
          status?.mode === 'paused'
            ? 'Midlertidigt lukket'
            : status?.mode === 'preview'
              ? 'Forhåndsvisning'
              : 'Kommer snart'
        }}
      </h2>
      <p v-if="status?.opensAt">Åbner {{ new Date(status.opensAt).toLocaleString('da-DK') }}</p>
      <p v-else>Området er ikke åbent endnu.</p></template
    >
    <button
      v-if="features.error.value"
      class="chip"
      @click="features.reload"
    >
      Prøv igen
    </button>
    <NuxtLink
      to="/spil"
      class="chip"
      >Til spiloversigten</NuxtLink
    >
  </section>
  <slot v-else />
</template>
<style scoped>
.feature-gate {
  padding: 32px 20px;
  max-width: 640px;
  margin: auto;
}
.feature-gate .chip {
  margin: 8px;
  display: inline-flex;
}
</style>
