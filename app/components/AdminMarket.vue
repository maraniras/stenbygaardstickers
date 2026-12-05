<script setup lang="ts">
import type { MarketCompany, MarketConfig } from '../../shared/types/market'
import { marketStartAt, marketStartDate } from '../../shared/utils/market-hours'
import { MARKET_MAX_COMPANIES } from '../../shared/utils/market'
import { uploadAvatar } from '../utils/upload'
import { defaultMarketLogo } from '../utils/marketLogos'
const config = ref<MarketConfig>(),
  error = ref(''),
  saved = ref(false),
  busy = ref(false),
  uploading = ref(false)
const opening = ref(''),
  editing = ref<string | null>(null)
const blank = (): MarketCompany => ({
  id: '',
  name: '',
  ticker: '',
  logo: null,
  initialPrice: 10,
  risk: 'medium',
})
const form = ref(blank())
const companyDate = ref('')
const backgroundStatus = ref('')
const pushStatus = ref('')
const clock = ref(Date.now())
const launched = computed(
  () => !!config.value?.opensAt && Date.parse(config.value.opensAt) <= clock.value,
)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    clock.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
async function togglePause() {
  if (!config.value || busy.value) return
  busy.value = true
  error.value = ''
  saved.value = false
  try {
    config.value = await $fetch<MarketConfig>('/api/admin/market-state', {
      method: 'POST',
      body: { revision: config.value.revision, action: config.value.pausedAt ? 'resume' : 'pause' },
    })
    saved.value = true
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Kunne ikke ændre Bananbørsens status.'
  } finally {
    busy.value = false
  }
}
onMounted(async () => {
  try {
    const loaded = await $fetch<MarketConfig & { backgroundStatus: string; pushStatus: string }>(
      '/api/admin/market',
    )
    backgroundStatus.value = loaded.backgroundStatus
    pushStatus.value = loaded.pushStatus
    config.value = loaded
    opening.value = marketStartDate(loaded.opensAt)
  } catch {
    error.value = 'Kunne ikke hente markedsindstillinger'
  }
})
async function persist(companies: MarketCompany[]) {
  if (!config.value || busy.value) return
  busy.value = true
  error.value = ''
  saved.value = false
  try {
    const result = await $fetch<MarketConfig & { backgroundStatus: string; pushStatus: string }>(
      '/api/admin/market',
      {
        method: 'PUT',
        body: {
          ...config.value,
          companies,
          opensAt:
            config.value.opensAt && Date.parse(config.value.opensAt) <= Date.now()
              ? config.value.opensAt
              : opening.value
                ? marketStartAt(opening.value)
                : null,
        },
      },
    )
    config.value = result
    backgroundStatus.value = result.backgroundStatus
    pushStatus.value = result.pushStatus
    saved.value = true
    return true
  } catch (err: any) {
    error.value = err?.data?.statusMessage || err.message || 'Kunne ikke gemme'
  } finally {
    busy.value = false
  }
}
async function saveCompany() {
  if (!config.value) return
  if (!editing.value && !companyDate.value) {
    error.value = 'Vælg en åbningsdag for firmaet.'
    return
  }
  const company = {
    ...form.value,
    id: editing.value ?? crypto.randomUUID(),
    ...(companyDate.value ? { opensAt: marketStartAt(companyDate.value) } : {}),
  }
  const companies = editing.value
    ? config.value.companies.map((c) => (c.id === editing.value ? company : c))
    : [...config.value.companies, company]
  if (await persist(companies)) {
    editing.value = null
    form.value = blank()
    companyDate.value = ''
  }
}
function edit(company: MarketCompany) {
  form.value = { ...company }
  editing.value = company.id
  companyDate.value = marketStartDate(company.opensAt ?? null)
  saved.value = false
}
function resetEditor() {
  editing.value = null
  form.value = blank()
  companyDate.value = ''
}
async function logo(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 10 * 1024 * 1024) {
    error.value = 'Vælg et billede under 10 MB'
    return
  }
  uploading.value = true
  error.value = ''
  try {
    form.value.logo = await uploadAvatar(file)
  } catch (err: any) {
    error.value = err.message || 'Kunne ikke uploade logo'
  } finally {
    uploading.value = false
  }
}
</script>
<template>
  <div class="admin-market">
    <p
      v-if="error"
      class="err"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      v-if="saved"
      role="status"
    >
      Ændringerne er gemt.
    </p>
    <template v-if="config"
      ><section
        v-if="launched"
        class="market-card"
      >
        <h2>{{ config.pausedAt ? 'Bananbørsen er sat på pause' : 'Markedsstatus' }}</h2>
        <p class="market-subtle">
          {{
            config.pausedAt
              ? 'Handel og kurser står stille, indtil du åbner Bananbørsen igen.'
              : 'En pause stopper både køb, salg og kursudvikling. Bananbørsen åbner først igen, når du vælger det her.'
          }}
        </p>
        <button
          class="btn"
          :disabled="busy"
          @click="togglePause"
        >
          {{ busy ? 'Gemmer…' : config.pausedAt ? 'Åbn Bananbørsen igen' : 'Pause Bananbørsen' }}
        </button>
        <p
          v-if="config.pausedAt"
          class="market-subtle"
        >
          Når du åbner igen, gælder de normale åbningstider kl. 08–20.
        </p>
      </section>
      <AdminMarketStart
        v-if="!launched"
        v-model="opening"
        :locked="false"
        :busy="busy"
        :background-status="backgroundStatus"
        :push-status="pushStatus"
        :opens-at="config.opensAt"
        @save="persist(config.companies)"
      />

      <section class="market-card">
        <div class="company-list-heading">
          <h2>Firmaer</h2>
          <span>{{ config.companies.length }} / {{ MARKET_MAX_COMPANIES }}</span>
        </div>
        <p
          v-if="!config.companies.length"
          class="market-subtle"
        >
          Ingen firmaer oprettet endnu. Bananbørsen viser navngivne pladsholdere indtil da.
        </p>
        <div
          v-for="company in config.companies"
          :key="company.id"
          class="company-row"
        >
          <MarketLogo :company="company" /><span
            ><b>{{ company.name }}</b
            ><small>{{ company.ticker }} · {{ company.initialPrice }} 🍌</small
            ><MarketRiskBadge :risk="company.risk" /><MarketListingBadge
              :company="company"
              :now="clock" /></span
          ><button
            class="chip"
            @click="edit(company)"
          >
            Redigér
          </button>
        </div>
      </section>
      <form
        class="market-card"
        @submit.prevent="saveCompany"
      >
        <h2>{{ editing ? 'Redigér firma' : 'Opret firma' }}</h2>
        <label
          >Åbningsdag · kl. 08.00<input
            v-model="companyDate"
            type="date"
            :required="!editing"
            :disabled="!!editing && launched"
        /></label>
        <div class="logo-edit">
          <MarketLogo :company="form" /><label class="chip"
            >{{ uploading ? 'Uploader…' : 'Vælg logo'
            }}<input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              :disabled="uploading || busy"
              @change="logo" /></label
          ><button
            v-if="form.logo"
            type="button"
            class="chip"
            @click="form.logo = null"
          >
            {{ defaultMarketLogo(form.id) ? 'Brug standardlogo' : 'Fjern logo' }}
          </button>
        </div>
        <label
          >Firmanavn<input
            v-model="form.name"
            required
            maxlength="80"
            autocomplete="off" /></label
        ><label
          >Ticker<input
            v-model="form.ticker"
            required
            pattern="[A-Za-z0-9]{1,10}"
            maxlength="10"
            autocomplete="off"
            placeholder="Fx AKT" /></label
        ><label
          >Startkurs i bananer<input
            v-model.number="form.initialPrice"
            required
            type="number"
            min="1"
            max="2500"
            step="0.01" /></label
        ><label
          >Risiko<select v-model="form.risk">
            <option value="low">Lav</option>
            <option value="medium">Mellem</option>
            <option value="high">Høj</option>
          </select></label
        >
        <p class="market-subtle">Firmaets id bevares, når navn, ticker eller logo ændres.</p>
        <button
          class="btn"
          :disabled="
            busy || uploading || (!editing && config.companies.length >= MARKET_MAX_COMPANIES)
          "
        >
          {{ busy ? 'Gemmer…' : editing ? 'Gem firma' : 'Opret firma' }}</button
        ><button
          v-if="editing"
          type="button"
          class="chip"
          @click="resetEditor"
        >
          Annullér redigering
        </button>
      </form>
      <AdminMarketStart
        v-if="launched"
        v-model="opening"
        :locked="true"
        :busy="busy"
        :background-status="backgroundStatus"
        :push-status="pushStatus"
        :opens-at="config.opensAt"
        @save="persist(config.companies)"
      />
    </template>
  </div>
</template>
<style scoped>
.admin-market {
  max-width: 640px;
}
.admin-market label {
  display: grid;
  gap: 7px;
  margin: 16px 0;
  font-size: 12px;
  font-weight: 700;
}
.admin-market input:not([type='file']),
.admin-market select {
  min-height: 46px;
  min-width: 0;
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  font-size: 16px;
  padding: 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
}
.logo-edit {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.logo-edit label {
  margin: 0;
  cursor: pointer;
}
.logo-edit input {
  max-width: 100%;
  font-size: 12px;
}
.company-row > span:not(.market-logo) {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}
.company-row > span:not(.market-logo) > b,
.company-row > span:not(.market-logo) > small {
  display: block;
}
.admin-market .btn {
  margin-right: 8px;
}
.admin-market button:disabled {
  opacity: 0.45;
}
</style>
