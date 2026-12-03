<script setup lang="ts">
import type { AdventAdminCalendar } from '../../shared/types/advent'
import { adventPrizeIcon, adventPrizeAmount } from '../../shared/utils/advent-rewards'
const props = defineProps<{ name: string }>()
defineEmits<{ close: [] }>()
const { data, error, status, refresh } = useFetch<AdventAdminCalendar>('/api/admin/advent/user', {
  query: { name: props.name },
})
const opened = computed(() => data.value?.days.filter((day) => day.opening).length ?? 0)
const openedAt = (at: string) =>
  new Date(at).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
</script>
<template>
  <AppDialog
    :label="`Julekalender for ${name}`"
    @close="$emit('close')"
  >
    <section class="user-calendar">
      <header>
        <div>
          <h2>{{ name }}</h2>
          <p>{{ data?.year }} · {{ opened }}/24 låger åbnet</p>
        </div>
        <AppCloseButton
          label="Luk brugerens kalender"
          @click="$emit('close')"
        />
      </header>
      <p v-if="status === 'pending'">Henter kalenderen…</p>
      <p
        v-else-if="error"
        role="alert"
      >
        Kalenderen kunne ikke hentes.
        <button
          class="chip"
          @click="refresh()"
        >
          Prøv igen
        </button>
      </p>
      <template v-else-if="data">
        <section
          class="banana-summary"
          aria-label="Kalenderens bananer"
        >
          <span>Samlet ved alle 24 låger</span>
          <strong>{{ data.bananas.total.toLocaleString('da-DK') }} 🍌</strong>
          <div class="banana-breakdown">
            <span
              >Modtaget netto <b>{{ data.bananas.received.toLocaleString('da-DK') }} 🍌</b></span
            >
            <span
              >Resterende låger <b>{{ data.bananas.remaining.toLocaleString('da-DK') }} 🍌</b></span
            >
          </div>
          <p>
            Inkl. bananer ved fysiske præmier og fratrukket drillenisser. Gaver til venner tæller
            ikke med. Beløbet kan blive højere, hvis saldoen begrænser et tab.
          </p>
        </section>
        <p class="note">Kun visning. Lågerne åbnes ikke, og der uddeles ingen præmier.</p>
        <article
          v-for="day in data.days"
          :key="day.day"
          :class="{ opened: day.opening }"
        >
          <div class="door-number">{{ day.day }}<small>dec.</small></div>
          <img
            v-if="day.prize"
            :src="adventPrizeIcon(day.prize)"
            alt=""
            width="42"
            height="42"
          />
          <div class="door-detail">
            <b>{{ day.prize?.title ?? 'Ikke fastlagt endnu' }}</b>
            <span v-if="day.prize"
              >{{ adventPrizeAmount(day.prize) > 0 ? '+' : ''
              }}{{ adventPrizeAmount(day.prize) }} 🍌<template
                v-if="day.opening && day.opening.amount !== adventPrizeAmount(day.prize)"
              >
                · faktisk saldoændring {{ day.opening.amount }} 🍌</template
              ></span
            >
            <span
              v-for="(extra, index) in day.extras"
              :key="index"
              >{{ extra.title }}</span
            >
            <small
              v-if="day.opening"
              class="opened-label"
              >Åbnet {{ openedAt(day.opening.openedAt) }}</small
            ><small v-else>Ikke åbnet</small>
            <small v-if="day.opening?.fulfilment">{{
              day.opening.fulfilment === 'delivered' ? 'Udleveret' : 'Afventer udlevering'
            }}</small>
          </div>
        </article>
      </template>
    </section>
  </AppDialog>
</template>
<style scoped>
.user-calendar {
  padding: 22px 16px;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}
h2 {
  font-size: 22px;
  margin: 0;
  overflow-wrap: anywhere;
}
p {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.6;
}
.note {
  margin-bottom: 18px;
}
.banana-summary {
  padding: 16px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: var(--surface-2);
  font-size: 12px;
}
.banana-summary > strong {
  display: block;
  margin-top: 4px;
  font-size: 26px;
}
.banana-breakdown {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.banana-breakdown b {
  display: block;
  margin-top: 4px;
}
.banana-summary p {
  margin-bottom: 0;
  font-size: 11px;
}
article {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 10px;
  margin-bottom: 8px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
}
article.opened {
  border-color: color-mix(in srgb, #50bb91 45%, var(--hairline));
}
.door-number {
  min-width: 28px;
  text-align: center;
  font-weight: 800;
  font-size: 18px;
}
small {
  display: block;
  font-size: 10px;
  color: var(--muted);
  margin-top: 3px;
}
.door-detail {
  min-width: 0;
  font-size: 12px;
  line-height: 1.5;
}
.door-detail span {
  display: block;
}
.opened-label {
  color: light-dark(#267748, #8ad9a4);
  font-weight: 650;
}
img {
  flex-shrink: 0;
  object-fit: contain;
}
</style>
