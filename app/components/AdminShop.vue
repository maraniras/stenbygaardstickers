<script setup lang="ts">
import type { ShopConfig, ShopSale, ShopOffer, ShopTarget } from '../../shared/types/shop'
import { SHOP_ITEMS, SHOP_TIERS, shopOfferPeriod } from '../../shared/utils/shop'
import { crosswordOpeningTime } from '../../shared/utils/crossword'
const config = ref<ShopConfig>()
const error = ref(''),
  success = ref(''),
  busy = ref(false),
  opening = ref(''),
  pushStatus = ref('')
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
const local = (iso: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(iso))
    .replace(' ', 'T')
const pretty = (iso: string) =>
  new Date(iso).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
const iso = (value: string) => {
  const date = crosswordOpeningTime(value)
  if (!date) throw Error('Vælg dato og tid')
  return date
}
const status = (start: string, end: string) =>
  now.value < Date.parse(start) ? 'Planlagt' : now.value >= Date.parse(end) ? 'Afsluttet' : 'Aktivt'
const sale = ref({
  id: '',
  name: '',
  startsAt: '',
  endsAt: '',
  banner: 'christmas' as ShopSale['banner'],
})
const offer = ref({ id: '', name: '', percent: 15, saleId: '', startsAt: '', endsAt: '' })
const targets = ref<string[]>([])
const categoryNames = { frames: 'Rammer', banners: 'Bannere' }
async function load() {
  error.value = ''
  try {
    config.value = await $fetch<ShopConfig>('/api/admin/shop')
    opening.value = local(config.value.opensAt)
  } catch {
    error.value = 'Kunne ikke hente shoppen.'
  }
}
onMounted(() => {
  void load()
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
async function save(next: ShopConfig) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  success.value = ''
  try {
    const result = await $fetch<ShopConfig & { pushStatus: string }>('/api/admin/shop', {
      method: 'PUT',
      body: next,
    })
    config.value = result
    opening.value = local(result.opensAt)
    pushStatus.value = result.pushStatus
    success.value = 'Ændringerne er gemt.'
    return true
  } catch (e: any) {
    error.value = e?.data?.statusMessage || e?.message || 'Kunne ikke gemme.'
    return false
  } finally {
    busy.value = false
  }
}
async function saveOpening() {
  if (!config.value) return
  try {
    await save({ ...config.value, opensAt: iso(opening.value) })
  } catch (e) {
    error.value = (e as Error).message
  }
}
function editSale(s: ShopSale) {
  sale.value = { ...s, startsAt: local(s.startsAt), endsAt: local(s.endsAt) }
}
function resetSale() {
  sale.value = { id: '', name: '', startsAt: '', endsAt: '', banner: 'christmas' }
}
async function saveSale() {
  if (!config.value) return
  try {
    const s: ShopSale = {
      ...sale.value,
      id: sale.value.id || crypto.randomUUID(),
      startsAt: iso(sale.value.startsAt),
      endsAt: iso(sale.value.endsAt),
    }
    if (
      await save({
        ...config.value,
        sales: [...config.value.sales.filter((x) => x.id !== s.id), s],
      })
    )
      resetSale()
  } catch (e) {
    error.value = (e as Error).message
  }
}
function editOffer(o: ShopOffer) {
  offer.value = {
    ...o,
    saleId: o.saleId ?? '',
    startsAt: local(o.startsAt),
    endsAt: local(o.endsAt),
  }
  targets.value = o.targets.flatMap((t) =>
    t.kind === 'item'
      ? [`item|${t.key}`]
      : t.kind === 'category'
        ? [`category|${t.category}`]
        : t.prices.map((p) => `tier|${t.category}|${p}`),
  )
}
function resetOffer() {
  offer.value = { id: '', name: '', percent: 15, saleId: '', startsAt: '', endsAt: '' }
  targets.value = []
}
async function saveOffer() {
  if (!config.value) return
  try {
    const selected: ShopTarget[] = targets.value.map((value) => {
      const [kind, category, price] = value.split('|')
      return kind === 'item'
        ? { kind: 'item', key: category! }
        : kind === 'category'
          ? { kind: 'category', category: category as 'frames' | 'banners' }
          : { kind: 'tier', category: category as 'frames' | 'banners', prices: [Number(price)] }
    })
    const period = offer.value.saleId
      ? config.value.sales.find((s) => s.id === offer.value.saleId)
      : null
    const o: ShopOffer = {
      id: offer.value.id || crypto.randomUUID(),
      name: offer.value.name,
      percent: offer.value.percent,
      saleId: offer.value.saleId || null,
      startsAt: period?.startsAt ?? iso(offer.value.startsAt),
      endsAt: period?.endsAt ?? iso(offer.value.endsAt),
      targets: selected,
    }
    if (
      await save({
        ...config.value,
        offers: [...config.value.offers.filter((x) => x.id !== o.id), o],
      })
    )
      resetOffer()
  } catch (e) {
    error.value = (e as Error).message
  }
}
async function deleteSale(id: string) {
  if (config.value)
    await save({
      ...config.value,
      sales: config.value.sales.filter((s) => s.id !== id),
      offers: config.value.offers.filter((o) => o.saleId !== id),
    })
}
async function deleteOffer(id: string) {
  if (config.value)
    await save({ ...config.value, offers: config.value.offers.filter((o) => o.id !== id) })
}
</script>
<template>
  <div class="admin-shop">
    <p
      v-if="error"
      class="err"
      role="alert"
    >
      {{ error }}
      <button
        class="chip"
        :disabled="busy"
        @click="load"
      >
        Genindlæs
      </button>
    </p>
    <p
      v-if="success"
      role="status"
    >
      {{ success }}
    </p>
    <p v-if="!config">Henter shop…</p>
    <template v-else>
      <section class="card">
        <h2>Åbning af shoppen</h2>
        <p>Køb er låst indtil åbningen. Åbningsbeskeden sendes automatisk ved åbningen.</p>
        <form @submit.prevent="saveOpening">
          <label
            >Åbningstidspunkt<input
              v-model="opening"
              type="datetime-local"
              required /></label
          ><button
            class="btn"
            :disabled="busy"
          >
            Gem åbningstidspunkt
          </button>
        </form>
        <p v-if="pushStatus">
          Push:
          {{
            pushStatus === 'development'
              ? 'Lokal test · ingen push sendes'
              : pushStatus === 'failed'
                ? 'Kunne ikke planlægges. Prøv at gemme igen.'
                : pushStatus === 'started'
                  ? 'Åbningstidspunktet er passeret'
                  : pushStatus === 'cancelled'
                    ? 'Åbningsbeskeden er annulleret i System'
                    : 'Åbningsbeskeden er planlagt'
          }}
        </p>
      </section>
      <section class="card">
        <h2>Udsalg</h2>
        <p>
          Udsalg vises som bannere i shoppen, mens de er aktive. Tilknyttede tilbud arver udsalgets
          start og slut — også når du ændrer dem.
        </p>
        <article
          v-for="s in config.sales"
          :key="s.id"
        >
          <strong>{{ s.name }}</strong
          ><small
            >{{ status(s.startsAt, s.endsAt) }} · {{ pretty(s.startsAt) }} –
            {{ pretty(s.endsAt) }}</small
          >
          <div class="actions">
            <button
              class="chip"
              @click="editSale(s)"
            >
              Redigér</button
            ><button
              class="chip"
              :disabled="busy"
              @click="deleteSale(s.id)"
            >
              Slet udsalg og dets tilbud
            </button>
          </div>
        </article>
        <form @submit.prevent="saveSale">
          <h3>{{ sale.id ? 'Redigér udsalg' : 'Opret udsalg' }}</h3>
          <label
            >Navn<input
              v-model="sale.name"
              maxlength="100"
              required
              placeholder="Fx Januarudsalg"
          /></label>
          <div class="dates">
            <label
              >Start<input
                v-model="sale.startsAt"
                type="datetime-local"
                required /></label
            ><label
              >Slut<input
                v-model="sale.endsAt"
                type="datetime-local"
                required
            /></label>
          </div>
          <label
            >Banner<select v-model="sale.banner">
              <option value="christmas">Jul · gaver og gran</option>
              <option value="classic">Klassisk · butikkens farver</option>
            </select></label
          >
          <div class="actions">
            <button
              class="btn"
              :disabled="busy"
            >
              Gem udsalg</button
            ><button
              v-if="sale.id"
              type="button"
              class="chip"
              @click="resetSale"
            >
              Annuller
            </button>
          </div>
        </form>
      </section>
      <section class="card">
        <h2>Tilbud</h2>
        <p>
          Tilbud kan gælde hele kategorier, bestemte prisniveauer eller enkelte varer. Hvis flere
          tilbud matcher, får kunden den største rabat.
        </p>
        <article
          v-for="o in config.offers"
          :key="o.id"
        >
          <strong>{{ o.name }} · {{ o.percent }} %</strong
          ><small
            >{{
              o.saleId ? config.sales.find((s) => s.id === o.saleId)?.name : 'Selvstændigt tilbud'
            }}
            ·
            {{
              status(shopOfferPeriod(o, config)!.startsAt, shopOfferPeriod(o, config)!.endsAt)
            }}</small
          ><small
            >{{ pretty(shopOfferPeriod(o, config)!.startsAt) }} –
            {{ pretty(shopOfferPeriod(o, config)!.endsAt) }}</small
          >
          <div class="actions">
            <button
              class="chip"
              @click="editOffer(o)"
            >
              Redigér</button
            ><button
              class="chip"
              :disabled="busy"
              @click="deleteOffer(o.id)"
            >
              Slet tilbud
            </button>
          </div>
        </article>
        <form @submit.prevent="saveOffer">
          <h3>{{ offer.id ? 'Redigér tilbud' : 'Opret tilbud' }}</h3>
          <label
            >Navn<input
              v-model="offer.name"
              required
              maxlength="100" /></label
          ><label
            >Rabat i procent<input
              v-model.number="offer.percent"
              required
              type="number"
              min="1"
              max="99"
              step="1" /></label
          ><label
            >Tilknyt udsalg<select v-model="offer.saleId">
              <option value="">Intet · vælg egne tidspunkter</option>
              <option
                v-for="s in config.sales"
                :key="s.id"
                :value="s.id"
              >
                {{ s.name }}
              </option>
            </select></label
          >
          <div
            v-if="!offer.saleId"
            class="dates"
          >
            <label
              >Start<input
                v-model="offer.startsAt"
                type="datetime-local"
                required /></label
            ><label
              >Slut<input
                v-model="offer.endsAt"
                type="datetime-local"
                required
            /></label>
          </div>
          <p v-else>Tidspunkterne følger det valgte udsalg.</p>
          <fieldset>
            <legend>Hele kategorier</legend>
            <label
              v-for="(text, category) in categoryNames"
              :key="category"
              class="check"
              ><input
                v-model="targets"
                type="checkbox"
                :value="`category|${category}`"
              />{{ text }}</label
            >
          </fieldset>
          <fieldset>
            <legend>Prisniveauer</legend>
            <div
              v-for="(prices, category) in SHOP_TIERS"
              :key="category"
            >
              <b>{{ categoryNames[category] }}</b
              ><label
                v-for="price in prices"
                :key="price"
                class="check"
                ><input
                  v-model="targets"
                  type="checkbox"
                  :value="`tier|${category}|${price}`"
                />{{ price.toLocaleString('da-DK') }} 🍌</label
              >
            </div>
          </fieldset>
          <fieldset>
            <legend>Enkelte varer</legend>
            <label
              v-for="item in SHOP_ITEMS"
              :key="item.key"
              class="check"
              ><input
                v-model="targets"
                type="checkbox"
                :value="`item|${item.key}`"
              />{{ item.name }} · {{ categoryNames[item.category] }}</label
            >
          </fieldset>
          <div class="actions">
            <button
              class="btn"
              :disabled="busy || !targets.length"
            >
              Gem tilbud</button
            ><button
              v-if="offer.id"
              class="chip"
              type="button"
              @click="resetOffer"
            >
              Annuller
            </button>
          </div>
        </form>
      </section>
    </template>
  </div>
</template>
<style scoped>
.admin-shop {
  display: grid;
  gap: 20px;
  max-width: 760px;
}
.card {
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
  min-width: 0;
}
h2 {
  font-size: 21px;
}
p,
small {
  color: var(--muted);
  overflow-wrap: anywhere;
}
form {
  display: grid;
  gap: 14px;
  margin-top: 20px;
}
label:not(.check) {
  display: grid;
  gap: 7px;
}
.dates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}
input:not([type='checkbox']),
select {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 44px;
  padding: 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
}
fieldset {
  min-width: 0;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  padding: 14px;
}
.check {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
}
.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
article {
  padding: 16px 0;
  border-bottom: 1px solid var(--hairline);
}
article small {
  display: block;
  margin: 7px 0;
}
</style>
