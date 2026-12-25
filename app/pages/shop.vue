<script setup lang="ts">
import type { ShopView, ShopListing } from '../../shared/types/shop'
import { shopCountdown, sortShopItems } from '../../shared/utils/shop'
useHead({ title: 'Shop · Stenbygaard Stickers' })
const user = useUser(),
  { name } = user,
  economy = useEconomy()
const data = ref<ShopView | null>(null),
  loading = ref(true),
  busy = ref(false),
  error = ref(''),
  success = ref('')
const section = ref<'frames' | 'banners' | 'all'>('frames'),
  saleFilter = ref<string | null>(null)
const selected = ref<ShopListing | null>(null),
  requestId = ref('')
const now = ref(Date.now())
let offset = 0,
  refreshTimer: ReturnType<typeof setTimeout> | undefined,
  ticker: ReturnType<typeof setInterval> | undefined,
  revision = 0
const wallet = computed(() => economy.walletState.value?.wallet.balance ?? 0)
const { frameFor, users } = useUsers()
const purchased = ref<ShopListing | null>(null)
const equipping = ref(false)
const previewFrame = computed(() =>
  selected.value?.category === 'frames'
    ? selected.value.id
    : name.value
      ? frameFor(name.value)
      : undefined,
)
const previewBanner = computed(() =>
  selected.value?.category === 'banners'
    ? selected.value.id
    : users.value.find((u) => name.value && sameName(u.name, name.value))?.banner,
)
async function usePurchase() {
  const item = purchased.value,
    token = userToken()
  if (!item || equipping.value || !token) return
  equipping.value = true
  try {
    await $fetch(item.category === 'frames' ? '/api/me/frames' : '/api/me/banners', {
      method: 'PUT',
      headers: { 'x-user-token': token },
      body: item.category === 'frames' ? { frame: item.id } : { banner: item.id },
      retry: 0,
    })
    if (token !== userToken()) return
    await Promise.allSettled([user.refreshMe(), useUsers().reload()])
    if (token !== userToken()) return
    success.value = `${item.name} er nu valgt på din profil.`
    purchased.value = null
  } catch (e: any) {
    if (token === userToken())
      error.value = e?.data?.statusMessage || 'Kunne ikke vælge varen. Prøv igen.'
  } finally {
    equipping.value = false
  }
}
const featured = computed(() => {
  const view = data.value
  if (!view?.open || view.sales.length) return []
  return ['daily', 'weekly'].flatMap((kind) =>
    view.items.filter((item) => item.featuredOffer === kind && !item.owned),
  )
})
const listed = computed(() =>
  sortShopItems(
    (data.value?.items ?? []).filter(
      (i) =>
        !i.owned &&
        (section.value === 'all' || i.category === section.value) &&
        (!saleFilter.value || i.saleIds.includes(saleFilter.value)),
    ),
  ),
)
const count = (category: string) =>
  (data.value?.items ?? []).filter((i) => !i.owned && i.category === category).length
const activeSale = computed(() => data.value?.sales.find((s) => s.id === saleFilter.value))
function saleLabel(id: string) {
  const items = (data.value?.items ?? []).filter((i) => i.saleIds.includes(id))
  const discounts = items.map((i) => i.discount)
  const max = Math.max(0, ...discounts),
    min = Math.min(...discounts)
  return items.length === data.value?.items.length && min === max
    ? `${max} % på alt`
    : `Spar op til ${max.toLocaleString('da-DK')} %`
}
const countdown = computed(() => {
  const ms = Math.max(0, Date.parse(data.value?.opensAt ?? '') - now.value)
  const seconds = Number.isFinite(ms) ? Math.ceil(ms / 1000) : 0
  return [
    { value: Math.floor(seconds / 86400), label: 'Dage' },
    { value: Math.floor((seconds % 86400) / 3600), label: 'Timer' },
    { value: Math.floor((seconds % 3600) / 60), label: 'Minutter' },
    { value: seconds % 60, label: 'Sekunder' },
  ]
})
const openingDate = computed(() =>
  data.value
    ? new Date(data.value.opensAt).toLocaleString('da-DK', {
        timeZone: 'Europe/Copenhagen',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '',
)
async function load() {
  const current = ++revision,
    token = userToken()
  try {
    const result = await $fetch<ShopView>('/api/shop', {
      headers: token ? { 'x-user-token': token } : {},
      retry: 0,
    })
    if (current !== revision || token !== userToken()) return
    data.value = result
    offset = Date.parse(result.serverNow) - Date.now()
    now.value = Date.now() + offset
    error.value = ''
    if (saleFilter.value && !result.sales.some((s) => s.id === saleFilter.value))
      saleFilter.value = null
    clearTimeout(refreshTimer)
    const next = result.nextChangeAt ? Date.parse(result.nextChangeAt) - now.value + 100 : 60000
    refreshTimer = setTimeout(() => void load(), Math.min(60000, Math.max(150, next)))
  } catch (e: any) {
    if (current === revision)
      error.value = e?.data?.statusMessage || 'Kunne ikke hente shoppen. Prøv igen.'
  } finally {
    if (current === revision) loading.value = false
  }
}
function show(item: ShopListing) {
  selected.value = item
  requestId.value = crypto.randomUUID()
  error.value = ''
  success.value = ''
}
function showSale(id: string) {
  saleFilter.value = id
  section.value = 'all'
  success.value = ''
}
function clearSale() {
  saleFilter.value = null
  section.value = 'frames'
}
async function buy() {
  const item = selected.value
  if (!item || busy.value || !data.value?.open || !name.value) return
  busy.value = true
  error.value = ''
  const owner = name.value,
    token = userToken()
  try {
    await $fetch('/api/shop/buy', {
      method: 'POST',
      headers: { 'x-user-token': token },
      body: { key: item.key, price: item.price, requestId: requestId.value },
      retry: 0,
    })
    if (token !== userToken() || owner !== name.value) return
    selected.value = null
    purchased.value = item
    success.value = `Du har købt ${item.name}. Du finder den under din profil.`
    if (data.value)
      data.value.items = data.value.items.map((i) =>
        i.key === item.key ? { ...i, owned: true } : i,
      )
    await Promise.allSettled([load(), economy.reload(), user.refreshMe(), useUsers().reload()])
  } catch (e: any) {
    if (token === userToken()) {
      const message =
        e?.data?.statusMessage ||
        'Købet kunne ikke bekræftes. Prøv igen — samme køb bliver kun betalt én gang.'
      await load()
      if (selected.value) {
        const updated = data.value?.items.find((i) => i.key === item.key)
        if (updated?.owned) selected.value = null
        else if (updated) selected.value = updated
      }
      error.value = message
    }
  } finally {
    busy.value = false
  }
}
watch(name, () => {
  data.value = null
  selected.value = null
  purchased.value = null
  success.value = ''
  loading.value = true
  void load()
})
onMounted(() => {
  void load()
  ticker = setInterval(() => {
    now.value = Date.now() + offset
  }, 1000)
})
onBeforeUnmount(() => {
  revision++
  clearTimeout(refreshTimer)
  clearInterval(ticker)
})
</script>
<template>
  <div class="shop-page">
    <PageHeader title="Shop"
      ><template #actions
        ><BananaBalance
          v-if="economy.walletState.value"
          :balance="wallet" /></template
    ></PageHeader>
    <LoadingCards
      v-if="loading && !data"
      grid
      :count="4"
      label="Henter shop…"
    />
    <section
      v-if="data && !data.open"
      class="opening"
    >
      <span class="eyebrow">Shoppen åbner snart</span>
      <h2>Gør plads til dit nye look</h2>
      <p>Åbner {{ openingDate }}.</p>
      <div
        class="countdown"
        role="timer"
        aria-label="Tid til shoppen åbner"
      >
        <div
          v-for="part in countdown"
          :key="part.label"
        >
          <strong>{{ String(part.value).padStart(2, '0') }}</strong
          ><small>{{ part.label }}</small>
        </div>
      </div>
      <p class="muted">Du kan se og prøve varerne allerede nu.</p>
    </section>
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
        Opdater
      </button>
    </p>
    <div
      v-if="success"
      class="purchase-success"
      role="status"
    >
      <p>{{ success }}</p>
      <button
        v-if="purchased"
        class="btn"
        :disabled="equipping"
        @click="usePurchase"
      >
        {{ equipping ? 'Vælger…' : 'Brug nu' }}
      </button>
      <NuxtLink to="/mig">Gå til min profil →</NuxtLink>
    </div>
    <template v-if="data">
      <button
        v-for="sale in data.sales"
        :key="sale.id"
        class="sale-banner"
        :class="sale.banner"
        :aria-pressed="saleFilter === sale.id"
        @click="showSale(sale.id)"
      >
        <span class="eyebrow">Udsalg</span><strong>{{ sale.name }}</strong
        ><span>{{ saleLabel(sale.id) }} · Se alle tilbud →</span
        ><small>Slutter om {{ shopCountdown(sale.endsAt, now) }}</small>
      </button>
      <div
        v-if="featured.length"
        class="featured-offers"
        aria-label="Fremhævede tilbud"
      >
        <button
          v-for="item in featured"
          :key="item.key"
          type="button"
          class="sale-banner featured-offer"
          @click="show(item)"
        >
          <span class="featured-preview"
            ><ShopItemPreview
              :item="item"
              :name="name"
          /></span>
          <span class="featured-details">
            <span class="eyebrow">{{
              item.featuredOffer === 'daily' ? 'Dagens tilbud' : 'Ugens tilbud'
            }}</span>
            <strong>{{ item.name }}</strong>
            <span class="prices">
              <del>{{ item.basePrice.toLocaleString('da-DK') }}</del>
              <b>{{ item.price.toLocaleString('da-DK') }} 🍌</b>
              <span class="discount">−{{ item.discount.toLocaleString('da-DK') }} %</span>
            </span>
            <small v-if="item.offerEndsAt"
              >Slutter om {{ shopCountdown(item.offerEndsAt, now) }}</small
            >
          </span>
        </button>
      </div>
      <nav
        class="shop-sections"
        aria-label="Shopkategorier"
      >
        <button
          :aria-pressed="section === 'frames'"
          @click="section = 'frames'"
        >
          Rammer <span>{{ count('frames') }}</span></button
        ><button
          :aria-pressed="section === 'banners'"
          @click="section = 'banners'"
        >
          Bannere <span>{{ count('banners') }}</span></button
        ><button
          v-if="saleFilter"
          :aria-pressed="section === 'all'"
          @click="section = 'all'"
        >
          Alle tilbud
        </button>
      </nav>
      <div
        v-if="saleFilter"
        class="sale-filter"
      >
        <b>{{ activeSale?.name }}</b
        ><button
          class="chip"
          @click="clearSale"
        >
          Vis alle varer
        </button>
      </div>
      <div class="section-title">
        <h2>
          {{
            section === 'frames'
              ? 'Profilrammer'
              : section === 'banners'
                ? 'Profilbannere'
                : 'Alle tilbud'
          }}
        </h2>
        <span>{{ listed.length }} varer · dyreste først</span>
      </div>
      <div class="items">
        <button
          v-for="item in listed"
          :key="item.key"
          class="item-card"
          :class="item.category"
          @click="show(item)"
        >
          <span class="artwork"
            ><ShopItemPreview
              :item="item"
              :name="name"
          /></span>
          <h3>{{ item.name }}</h3>
          <span class="prices"
            ><del v-if="item.discount">{{ item.basePrice.toLocaleString('da-DK') }}</del
            ><strong>{{ item.price.toLocaleString('da-DK') }} 🍌</strong
            ><span
              v-if="item.discount"
              class="discount"
              >−{{ item.discount.toLocaleString('da-DK') }} %</span
            ></span
          ><small
            v-if="item.offerEndsAt"
            class="offer-countdown"
            >Tilbud slutter om {{ shopCountdown(item.offerEndsAt, now) }}</small
          ><span class="try-label">Se {{ item.category === 'frames' ? 'ramme' : 'banner' }} ↗</span>
        </button>
      </div>
      <p
        v-if="!listed.length"
        class="empty"
      >
        {{
          saleFilter
            ? 'Ingen flere tilbud i dette udvalg.'
            : 'Du ejer allerede alle varer i denne kategori.'
        }}
      </p>
    </template>
    <AppDialog
      v-if="selected"
      :label="selected.name"
      @close="!busy && (selected = null)"
      ><div class="product-dialog">
        <AppCloseButton
          class="close"
          :disabled="busy"
          @click="selected = null"
        /><ProfileLookPreview
          class="large-preview"
          :name="name"
          :frame="previewFrame"
          :banner="previewBanner"
        />
        <h2>{{ selected.name }}</h2>
        <p>{{ selected.description }}</p>
        <div class="prices">
          <del v-if="selected.discount">{{ selected.basePrice.toLocaleString('da-DK') }}</del
          ><strong>{{ selected.price.toLocaleString('da-DK') }} 🍌</strong
          ><span
            v-if="selected.discount"
            class="discount"
            >−{{ selected.discount.toLocaleString('da-DK') }} %</span
          >
        </div>
        <p v-if="selected.offerEndsAt">
          Tilbud slutter om {{ shopCountdown(selected.offerEndsAt, now) }}
        </p>
        <p
          v-if="error"
          class="err"
          role="alert"
        >
          {{ error }}
        </p>
        <NuxtLink
          v-if="!name"
          class="btn"
          to="/mig"
          >Vælg dit navn for at købe</NuxtLink
        ><button
          v-else
          class="btn"
          :disabled="busy || !data?.open || wallet < selected.price"
          @click="buy"
        >
          {{
            busy
              ? 'Køber…'
              : !data?.open
                ? 'Køb åbner ' + openingDate
                : wallet < selected.price
                  ? 'Ikke nok bananer'
                  : `Bekræft køb · ${selected.price.toLocaleString('da-DK')} 🍌`
          }}
        </button>
        <p class="muted">Du ejer varen permanent og kan vælge den under din profil.</p>
      </div></AppDialog
    >
  </div>
</template>
<style scoped>
.shop-page {
  max-width: 680px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 24px;
}
.opening {
  padding: 24px;
  border: 1px solid var(--hairline);
  border-radius: 24px;
  background: var(--surface);
  text-align: center;
  margin-bottom: 22px;
}
.opening h2 {
  margin: 10px 0;
}
.opening p {
  color: var(--muted);
}
.countdown {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 22px 0;
}
.countdown div {
  padding: 14px 5px;
  background: var(--surface-2);
  border-radius: 14px;
}
.countdown strong {
  display: block;
  font-size: 26px;
  font-variant-numeric: tabular-nums;
}
.countdown small {
  display: block;
  font-size: 11px;
  color: var(--muted);
}
.sale-banner {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  min-height: 180px;
  padding: 24px;
  margin-bottom: 20px;
  box-sizing: border-box;
  border: 1px solid var(--hairline);
  border-radius: 24px;
  cursor: pointer;
  background: linear-gradient(120deg, var(--surface-2), var(--accent-soft));
  color: var(--text);
  text-align: left;
}
.sale-banner.christmas {
  background:
    linear-gradient(90deg, #062216e8, #06221666 60%, transparent),
    url('/shop/sales/opening-christmas-v1.webp') center/cover;
  color: #fff;
}
.sale-banner strong {
  font-size: 28px;
}
.sale-banner small {
  margin-top: auto;
}
.featured-offers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 12px;
  margin-bottom: 20px;
}
.featured-offer {
  display: grid;
  grid-template-columns: clamp(68px, 22%, 100px) minmax(0, 1fr);
  align-items: center;
  min-height: 0;
  padding: 14px;
  gap: 14px;
  margin: 0;
}
.featured-preview {
  min-width: 0;
}
.featured-details {
  min-width: 0;
  display: grid;
  gap: 6px;
}
.featured-details strong {
  font-size: 19px;
  overflow-wrap: anywhere;
}
.featured-details .prices {
  justify-content: flex-start;
}
.shop-sections {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}
.shop-sections button {
  padding: 12px 16px;
  min-height: 44px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-weight: 700;
}
.shop-sections button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-accent);
}
.shop-sections span {
  opacity: 0.7;
}
.section-title,
.sale-filter {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.section-title h2 {
  font-size: 21px;
}
.section-title > span,
.try-label,
.muted {
  color: var(--muted);
  font-size: 12px;
}
.items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.item-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding: 16px 12px;
  border: 1px solid var(--hairline);
  border-radius: 24px;
  background: var(--surface);
  color: var(--text);
  text-align: center;
  cursor: pointer;
}
.artwork {
  width: 100%;
  display: block;
  aspect-ratio: 1;
}
.banners .artwork {
  aspect-ratio: 1.6;
  display: flex;
  align-items: center;
}
.artwork :deep(.banner-preview) {
  width: 100%;
}
.item-card h3 {
  margin: 0;
  font-size: 17px;
}
.prices {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}
.prices del {
  font-size: 12px;
  color: var(--muted);
}
.discount {
  font-size: 12px;
  border-radius: 8px;
  padding: 4px 7px;
  background: #b91c32;
  color: #ffffff;
  font-weight: 700;
}
.offer-countdown {
  font-size: 11px;
  color: var(--muted);
  min-height: 16px;
}
.product-dialog {
  position: relative;
  padding: 58px 24px 24px;
  text-align: center;
}
.close {
  position: absolute;
  top: 14px;
  right: 14px;
}
.large-preview {
  max-width: 290px;
  margin: 0 auto 20px;
}
.product-dialog h2 {
  margin-bottom: 12px;
}
.product-dialog p {
  line-height: 1.5;
}
.product-dialog > .btn {
  width: 100%;
  box-sizing: border-box;
  margin-top: 20px;
}
.purchase-success {
  padding: 16px;
  border-radius: 16px;
  background: var(--accent-soft);
  color: var(--text);
}
.purchase-success a {
  display: block;
  color: inherit;
  margin-top: 8px;
}
.empty {
  text-align: center;
  padding: 24px;
  color: var(--muted);
}
</style>
