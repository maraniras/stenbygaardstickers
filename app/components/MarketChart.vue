<script setup lang="ts">
import { marketChartTime } from '../../shared/utils/market-hours'
import type { MarketSeries } from '../../shared/types/market'
import { marketRanges, marketPeriodPoints, marketPeriodChange } from '../../shared/utils/market'
import { marketNumber, marketPercent } from '../utils/marketPreview'
const props = withDefaults(
  defineProps<{
    series: MarketSeries[]
    opensAt?: string | null
    initialMode?: 'percent' | 'indexed' | 'price'
    label: string
    dualScale?: boolean
    performance?: boolean
  }>(),
  { opensAt: null, initialMode: 'percent', dualScale: false },
)
const route = useRoute()
const mode = useViewState(
  () => `${route.path}:chart:${props.label}:mode`,
  () => (props.dualScale ? 'price' : props.initialMode),
)
if (props.performance) mode.value = 'percent'
const box = ref<HTMLElement>(),
  width = ref(360),
  active = ref<number | null>(null)
const range = defineModel<string>('range', { default: '7d' })
const savedRange = useViewState(
  () => `${route.path}:chart:${props.label}:range`,
  () => '7d',
)
if (range.value === '7d') range.value = savedRange.value
watch(range, (value) => {
  if (value) savedRange.value = value
})
const rightPadding = computed(() => (props.dualScale ? 64 : 14))
const plotWidth = computed(() => width.value - 54 - rightPadding.value)
const selectedPoints = computed(() =>
  marketPeriodPoints(props.series[0]?.points ?? [], range.value),
)
const baseline = computed(() => selectedPoints.value[0]?.value ?? 0)
const periodChange = computed(() => marketPeriodChange(props.series[0]?.points ?? [], range.value))
const toPercent = (value: number) => (baseline.value > 0 ? (value / baseline.value - 1) * 100 : 0)
const hidden = useViewState<string[]>(
  () => `${route.path}:chart:${props.label}:hidden`,
  () => [],
)
const colors = ['#3b9f72', '#d7a641', '#698add', '#bc78b7', '#d16e65', '#579fa8']
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    width.value = Math.max(260, entries[0]?.contentRect.width ?? 360)
  })
  if (box.value) observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())
const ranges = computed(() => marketRanges(props.opensAt))
const visible = computed(() => {
  return props.series
    .filter((s) => !hidden.value.includes(s.id))
    .map((s) => {
      const points = marketPeriodPoints(s.points, range.value)
      const start = points[0]?.value ?? 0
      return {
        ...s,
        points: points.map((p) => ({
          ...p,
          value:
            mode.value === 'price'
              ? p.value
              : start > 0
                ? mode.value === 'percent'
                  ? (p.value / start - 1) * 100
                  : (p.value / start) * 100
                : 0,
        })),
      }
    })
})
const coordinates = computed(
  () =>
    new Map(
      [...new Set(visible.value.flatMap((s) => s.points.map((p) => p.at)))].map((at) => [
        at,
        marketChartTime(at),
      ]),
    ),
)
const bounds = computed(() => {
  const points = visible.value.flatMap((s) => s.points),
    values = points.map((p) => p.value)
  const min = Math.min(...values, mode.value === 'percent' ? 0 : Infinity),
    max = Math.max(...values, mode.value === 'percent' ? 0 : -Infinity)
  const pad = Math.max((max - min) * 0.08, mode.value === 'price' ? 0.01 : 0.1)
  return {
    min: Number.isFinite(min) ? min - pad : 0,
    max: Number.isFinite(max) ? max + pad : 1,
    start: Math.min(...points.map((p) => p.at)),
    end: Math.max(...points.map((p) => p.at)),
  }
})
const x = (at: number) => {
  const start = coordinates.value.get(bounds.value.start) ?? 0
  const end = coordinates.value.get(bounds.value.end) ?? start
  return (
    54 + (((coordinates.value.get(at) ?? start) - start) / (end - start || 1)) * plotWidth.value
  )
}
const y = (v: number) =>
  14 + ((bounds.value.max - v) / (bounds.value.max - bounds.value.min || 1)) * 154
const path = (s: MarketSeries) => s.points.map((p) => `${x(p.at)},${y(p.value)}`).join(' ')
const valueLabel = (v: number) =>
  props.dualScale
    ? `${marketNumber(v)} 🍌 · ${marketPercent(toPercent(v))}`
    : mode.value === 'percent'
      ? marketPercent(v)
      : marketNumber(v)
const sample = computed(
  () =>
    visible.value[0]?.points[
      Math.min(active.value ?? 0, (visible.value[0]?.points.length ?? 1) - 1)
    ],
)
const dateLabel = (at: number) =>
  new Date(at).toLocaleString(
    'da-DK',
    range.value.endsWith('h')
      ? { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit' }
      : { timeZone: 'Europe/Copenhagen', day: 'numeric', month: 'short' },
  )
function hover(event: PointerEvent) {
  if (!box.value) return
  const fraction = Math.max(
    0,
    Math.min(1, (event.clientX - box.value.getBoundingClientRect().left - 54) / plotWidth.value),
  )
  const points = visible.value[0]?.points ?? []
  const target = 54 + fraction * plotWidth.value
  let nearest = 0
  for (let i = 1; i < points.length; i++)
    if (Math.abs(x(points[i]!.at) - target) < Math.abs(x(points[nearest]!.at) - target)) nearest = i
  active.value = points.length ? nearest : null
}
function toggle(id: string) {
  hidden.value = hidden.value.includes(id)
    ? hidden.value.filter((x) => x !== id)
    : [...hidden.value, id]
  active.value = null
}
function selectAll(selected: boolean) {
  hidden.value = selected ? [] : props.series.map((s) => s.id)
  active.value = null
}
function selectRange(id: string) {
  range.value = id
  active.value = null
}
</script>
<template>
  <div class="market-chart">
    <div class="chart-heading">
      <b>{{ label }}</b
      ><select
        v-if="!dualScale && !performance"
        v-model="mode"
        aria-label="Grafens visning"
      >
        <option value="percent">Afkast i %</option>
        <option value="indexed">Indeks 100</option>
        <option value="price">Bananer</option>
      </select>
    </div>
    <p
      v-if="dualScale && periodChange"
      class="chart-readout"
    >
      <b>{{ marketPercent(periodChange.percent) }}</b> · {{ marketNumber(periodChange.amount) }} 🍌
      i perioden
    </p>
    <div
      ref="box"
      class="chart-plot"
    >
      <svg
        v-if="visible.some((s) => s.points.length)"
        :viewBox="`0 0 ${width} 200`"
        role="img"
        :aria-label="`${label}, ${dualScale ? 'bananer og procentafkast' : mode === 'price' ? 'bananer' : mode === 'percent' ? 'procentafkast' : 'indeks 100'}`"
        @pointermove="hover"
        @pointerleave="active = null"
      >
        <g
          v-for="n in [0, 1, 2, 3]"
          :key="n"
        >
          <line
            x1="54"
            :x2="width - rightPadding"
            :y1="14 + (n * 154) / 3"
            :y2="14 + (n * 154) / 3"
            class="grid"
          />
          <text
            x="47"
            :y="18 + (n * 154) / 3"
            text-anchor="end"
          >
            {{ marketNumber(bounds.max - (n * (bounds.max - bounds.min)) / 3, 1)
            }}{{ mode === 'percent' ? '%' : '' }}
          </text>
          <text
            v-if="dualScale"
            :x="width - rightPadding + 7"
            :y="18 + (n * 154) / 3"
          >
            {{ marketNumber(toPercent(bounds.max - (n * (bounds.max - bounds.min)) / 3), 1) }}%
          </text>
        </g>
        <polyline
          v-for="s in visible"
          :key="s.id"
          :points="path(s)"
          fill="none"
          :stroke="colors[series.findIndex((item) => item.id === s.id) % colors.length]"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        <text
          x="54"
          y="192"
        >
          {{ dateLabel(bounds.start) }}
        </text>
        <text
          :x="width - rightPadding"
          y="192"
          text-anchor="end"
        >
          {{ dateLabel(bounds.end) }}
        </text>
        <line
          v-if="active !== null && sample"
          :x1="x(sample.at)"
          :x2="x(sample.at)"
          y1="14"
          y2="168"
          class="cursor"
        />
      </svg>
      <p
        v-else
        class="empty-chart"
      >
        {{
          series.length > 1 && !visible.length
            ? 'Vælg mindst ét firma for at vise grafen.'
            : 'Kursgrafen begynder, når markedet åbner.'
        }}
      </p>
    </div>
    <p
      v-if="active !== null && sample"
      class="chart-readout"
      aria-live="polite"
    >
      {{ new Date(sample.at).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' })
      }}<template v-if="visible.length === 1"> · {{ valueLabel(sample.value) }}</template>
    </p>
    <div
      class="range-buttons"
      aria-label="Grafperiode"
    >
      <button
        v-for="r in ranges"
        :key="r.id"
        :aria-pressed="range === r.id"
        @click="selectRange(r.id)"
      >
        {{ r.label }}
      </button>
    </div>
    <details
      v-if="series.length > 1"
      class="chart-legend"
    >
      <summary>Firmaer på grafen · {{ visible.length }}/{{ series.length }}</summary>
      <div class="legend-actions">
        <button
          :disabled="visible.length === series.length"
          @click="selectAll(true)"
        >
          Vælg alle
        </button>
        <button
          :disabled="!visible.length"
          @click="selectAll(false)"
        >
          Fravælg alle
        </button>
      </div>
      <div>
        <button
          v-for="(s, i) in series"
          :key="s.id"
          :aria-pressed="!hidden.includes(s.id)"
          @click="toggle(s.id)"
        >
          <i :style="{ background: colors[i % colors.length] }" />{{ s.name }}
        </button>
      </div>
    </details>
  </div>
</template>
<style scoped>
.chart-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.chart-heading select {
  max-width: 145px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--text);
  padding: 8px;
  font: inherit;
}
.chart-plot {
  width: 100%;
  min-height: 200px;
  margin-top: 12px;
}
svg {
  display: block;
  width: 100%;
  height: 200px;
  touch-action: pan-y;
}
text {
  font-size: 11px;
  fill: var(--muted);
}
.grid {
  stroke: var(--hairline);
  stroke-width: 1;
}
.cursor {
  stroke: var(--text);
  stroke-dasharray: 3 3;
  opacity: 0.5;
}
.empty-chart {
  min-height: 200px;
  display: grid;
  place-items: center;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}
.range-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.range-buttons button,
.chart-legend button {
  min-height: 40px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  padding: 6px 10px;
  background: var(--surface);
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.range-buttons button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--on-ink, white);
}
.chart-readout {
  font-size: 11px;
  color: var(--muted);
}
.chart-legend {
  font-size: 12px;
  margin-top: 12px;
}
.chart-legend summary {
  min-height: 40px;
  align-content: center;
  cursor: pointer;
}
.chart-legend > div {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.chart-legend button {
  display: flex;
  gap: 6px;
  align-items: center;
}
.chart-legend button[aria-pressed='false'] {
  opacity: 0.4;
}
.chart-legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.legend-actions {
  margin: 4px 0 10px;
}
.chart-legend button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
