<script setup lang="ts">
import { marketChartTime } from '../../shared/utils/market-hours'
import { marketTradeMarkers } from '../../shared/utils/market-trade-markers'
import type { MarketSeries, MarketChartTrade } from '../../shared/types/market'
import { marketRanges, marketPeriodPoints, marketPeriodChange } from '../../shared/utils/market'
import { marketNumber, marketPercent } from '../utils/marketFormat'
const props = withDefaults(
  defineProps<{
    series: MarketSeries[]
    trades?: MarketChartTrade[]
    opensAt?: string | null
    initialMode?: 'percent' | 'indexed' | 'price'
    label: string
    dualScale?: boolean
    priceToggle?: boolean
    performance?: boolean
    asOf?: number
  }>(),
  { opensAt: null, initialMode: 'percent', dualScale: false },
)
const route = useRoute()
const mode = useViewState(
  () => `${route.path}:chart:${props.label}:mode`,
  () => (props.dualScale ? 'price' : props.initialMode),
)
if (props.performance) mode.value = 'percent'
if (props.priceToggle && mode.value === 'indexed') mode.value = 'price'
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
  marketPeriodPoints(
    props.series.find((s) => props.performance || !hidden.value.includes(s.id))?.points ?? [],
    range.value,
  ),
)
const baseline = computed(() => selectedPoints.value[0]?.value ?? 0)
const periodChange = computed(() =>
  marketPeriodChange(
    props.series.find((s) => props.performance || !hidden.value.includes(s.id))?.points ?? [],
    range.value,
  ),
)
const toPercent = (value: number) => (baseline.value > 0 ? (value / baseline.value - 1) * 100 : 0)
const hidden = useViewState<string[]>(
  () => `${route.path}:chart:${props.label}:hidden`,
  () => [],
)
const colors = ['#3b9f72', '#d7a641', '#698add', '#bc78b7', '#d16e65', '#579fa8']
const gradientId = `market-fill-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
const seriesColor = (id: string) => {
  const i = props.series.findIndex((s) => s.id === id)
  return i < colors.length ? colors[Math.max(0, i)]! : `hsl(${(i * 137.508) % 360} 58% 61%)`
}
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    width.value = Math.max(260, entries[0]?.contentRect.width ?? 360)
  })
  if (box.value) observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())
const ranges = computed(() => marketRanges(props.opensAt, props.asOf ?? Date.now()))
const visible = computed(() => {
  return props.series
    .filter((s) => props.performance || !hidden.value.includes(s.id))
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
const tradeMarkers = computed(() =>
  marketTradeMarkers(
    visible.value.map((s) => ({
      ...s,
      points: props.series.find((raw) => raw.id === s.id)!.points,
    })),
    props.trades ?? [],
    range.value,
    mode.value,
    props.asOf ?? Date.now(),
  ),
)
const bounds = computed(() => {
  const points = [...visible.value.flatMap((s) => s.points), ...tradeMarkers.value],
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
  const start = marketChartTime(bounds.value.start)
  const end = marketChartTime(bounds.value.end)
  return 54 + ((marketChartTime(at) - start) / (end - start || 1)) * plotWidth.value
}
const y = (v: number) =>
  14 + ((bounds.value.max - v) / (bounds.value.max - bounds.value.min || 1)) * 154
const path = (s: MarketSeries) => s.points.map((p) => `${x(p.at)},${y(p.value)}`).join(' ')
const single = computed(() => (visible.value.length === 1 ? visible.value[0] : undefined))
const trendColor = computed(() => ((periodChange.value?.percent ?? 0) < 0 ? '#e98289' : '#50bb91'))
const lineColor = (id: string) => (single.value ? trendColor.value : seriesColor(id))
const area = computed(() => {
  const s = single.value
  const first = s?.points[0],
    last = s?.points.at(-1)
  return first && last ? `${x(first.at)},168 ${path(s!)} ${x(last.at)},168` : ''
})
const referenceValue = computed(() => single.value?.points[0]?.value ?? 0)
const latest = computed(() => single.value?.points.at(-1))
const displayPoint = computed(() => (active.value !== null ? sample.value : latest.value))
const summaryChange = computed(() =>
  displayPoint.value
    ? mode.value === 'price'
      ? toPercent(displayPoint.value.value)
      : mode.value === 'percent'
        ? displayPoint.value.value
        : displayPoint.value.value - 100
    : 0,
)
const extremes = computed(() => {
  const values = single.value?.points.map((p) => p.value) ?? []
  return values.length ? { low: Math.min(...values), high: Math.max(...values) } : null
})
const axisValue = (value: number) =>
  mode.value === 'percent'
    ? marketPercent(value)
    : `${marketNumber(value)}${mode.value === 'price' ? ' 🍌' : ''}`
const valueLabel = (v: number) =>
  props.dualScale
    ? `${marketNumber(v)} 🍌 · ${marketPercent(toPercent(v))}`
    : mode.value === 'percent'
      ? marketPercent(v)
      : `${marketNumber(v)}${mode.value === 'price' ? ' 🍌' : ''}`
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
function moveActive(direction: number) {
  const count = visible.value[0]?.points.length ?? 0
  if (count)
    active.value = Math.max(0, Math.min(count - 1, (active.value ?? count - 1) + direction))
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
  <div
    class="market-chart"
    :style="{ '--chart-trend': trendColor }"
  >
    <div class="chart-heading">
      <h2>{{ label }}</h2>
      <div
        v-if="priceToggle"
        class="mode-toggle"
        role="group"
        aria-label="Grafens visning"
      >
        <button
          :aria-pressed="mode === 'percent'"
          @click="mode = 'percent'"
        >
          %
        </button>
        <button
          :aria-pressed="mode === 'price'"
          @click="mode = 'price'"
        >
          Bananer
        </button>
      </div>
      <select
        v-else-if="!dualScale && !performance"
        v-model="mode"
        aria-label="Grafens visning"
      >
        <option value="percent">Afkast i %</option>
        <option value="indexed">Indeks 100</option>
        <option value="price">Bananer</option>
      </select>
    </div>
    <div
      v-if="single && displayPoint"
      class="chart-summary"
    >
      <div>
        <span class="summary-caption">{{
          active !== null ? dateLabel(displayPoint.at) : 'Seneste i perioden'
        }}</span>
        <strong
          :class="{
            'summary-positive': summaryChange >= 0.005,
            'summary-negative': summaryChange <= -0.005,
          }"
          >{{
            dualScale ? `${marketNumber(displayPoint.value)} 🍌` : valueLabel(displayPoint.value)
          }}</strong
        >
      </div>
      <span
        v-if="periodChange && mode !== 'percent'"
        class="trend-pill"
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path
            :d="summaryChange < 0 ? 'm3 4 4 4 3-3 3 7M9 12h4V8' : 'm3 12 4-4 3 3 3-7M9 4h4v4'"
          />
        </svg>
        {{ marketPercent(summaryChange) }}
      </span>
    </div>
    <div
      ref="box"
      class="chart-plot"
    >
      <svg
        v-if="visible.some((s) => s.points.length)"
        :viewBox="`0 0 ${width} 200`"
        role="img"
        :aria-label="`${label}, ${dualScale ? 'bananer og procentafkast' : mode === 'price' ? 'bananer' : mode === 'percent' ? 'procentafkast' : 'indeks 100'}`"
        tabindex="0"
        class="plot-svg"
        @pointerdown="hover"
        @pointermove="hover"
        @pointerleave="$event.pointerType !== 'touch' && (active = null)"
        @pointercancel="active = null"
        @keydown.left.prevent="moveActive(-1)"
        @keydown.right.prevent="moveActive(1)"
        @keydown.esc="active = null"
      >
        <defs>
          <linearGradient
            :id="gradientId"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop
              offset="0%"
              :stop-color="trendColor"
              stop-opacity="0.26"
            />
            <stop
              offset="100%"
              :stop-color="trendColor"
              stop-opacity="0.015"
            />
          </linearGradient>
        </defs>
        <polygon
          v-if="single"
          :points="area"
          :fill="`url(#${gradientId})`"
        />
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
        <line
          v-if="single"
          x1="54"
          :x2="width - rightPadding"
          :y1="y(referenceValue)"
          :y2="y(referenceValue)"
          class="reference-line"
        />
        <polyline
          v-for="s in visible"
          :key="s.id"
          :points="path(s)"
          fill="none"
          :stroke="lineColor(s.id)"
          :stroke-width="single ? 2.6 : 1.8"
          class="chart-line"
          :class="{ 'single-line': single }"
          vector-effect="non-scaling-stroke"
        />
        <g
          v-if="latest && active === null"
          :style="{ color: trendColor }"
          class="latest-point"
        >
          <circle
            :cx="x(latest.at)"
            :cy="y(latest.value)"
            r="6.5"
            fill="currentColor"
            opacity="0.16"
          />
          <circle
            :cx="x(latest.at)"
            :cy="y(latest.value)"
            r="3"
            fill="currentColor"
          />
        </g>
        <g
          v-for="trade in tradeMarkers"
          :key="trade.id"
          class="trade-marker"
        >
          <circle
            :cx="x(trade.at)"
            :cy="y(trade.value)"
            r="4.5"
            :fill="trade.side === 'buy' ? '#3b82f6' : '#ef4444'"
            stroke="var(--surface)"
            stroke-width="1.5"
            vector-effect="non-scaling-stroke"
          />
          <title>
            {{ trade.side === 'buy' ? 'Køb' : 'Salg' }} · {{ trade.quantity }} aktier ·
            {{ marketNumber(trade.price) }} 🍌 ·
            {{ new Date(trade.at).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' }) }}
          </title>
        </g>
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
        <g v-if="active !== null && sample">
          <template
            v-for="s in visible"
            :key="s.id"
          >
            <circle
              v-if="s.points.some((p) => p.at === sample!.at)"
              :cx="x(sample.at)"
              :cy="y(s.points.find((p) => p.at === sample!.at)!.value)"
              r="4"
              :fill="lineColor(s.id)"
              class="selected-point"
            />
          </template>
        </g>
      </svg>
      <p
        v-else
        class="empty-chart"
      >
        {{
          series.length > 1 && !visible.length
            ? 'Vælg mindst ét firma for at vise grafen.'
            : 'Kursgrafen begynder, når Bananbørsen åbner.'
        }}
      </p>
    </div>
    <div
      v-if="extremes"
      class="chart-extremes"
    >
      <span
        >Lav <b>{{ axisValue(extremes.low) }}</b></span
      >
      <span
        >Høj <b>{{ axisValue(extremes.high) }}</b></span
      >
    </div>
    <p
      v-if="tradeMarkers.length"
      class="trade-legend"
    >
      <span><i class="buy-dot" />Køb</span><span><i class="sell-dot" />Salg</span>
    </p>
    <p
      class="chart-readout"
      aria-live="polite"
    >
      <template v-if="active !== null && sample">
        <span>{{
          new Date(sample.at).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' })
        }}</span>
        <span v-if="visible.length === 1">{{ valueLabel(sample.value) }}</span>
      </template>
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
    <div
      v-if="performance && series.length > 1"
      class="comparison-legend"
      aria-label="Kurver på grafen"
    >
      <span
        v-for="s in series"
        :key="s.id"
        ><i :style="{ background: seriesColor(s.id) }" />{{
          s.id === 'portfolio' ? 'Din portefølje' : s.name
        }}</span
      >
    </div>
    <details
      v-else-if="series.length > 1"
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
          v-for="s in series"
          :key="s.id"
          :aria-pressed="!hidden.includes(s.id)"
          @click="toggle(s.id)"
        >
          <i :style="{ background: seriesColor(s.id) }" />{{ s.name }}
        </button>
      </div>
    </details>
  </div>
</template>
<style scoped>
.trade-legend {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--muted);
  margin: 8px 0;
}
.trade-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.trade-legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.buy-dot {
  background: #3b82f6;
}
.sell-dot {
  background: #ef4444;
}
.comparison-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  margin-top: 14px;
  color: var(--muted);
  font-size: 12px;
}
.comparison-legend span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.comparison-legend i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}
.chart-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: var(--muted);
  letter-spacing: 0.01em;
}
.market-chart {
  --chart-trend: #50bb91;
}
.chart-heading h2 {
  margin: 0;
  font: inherit;
  font-weight: 650;
}
.mode-toggle {
  display: flex;
  flex-shrink: 0;
  padding: 3px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
}
.mode-toggle button {
  min-height: 40px;
  min-width: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}
.mode-toggle button[aria-pressed='true'] {
  background: var(--ink);
  color: #fff;
}
.mode-toggle button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.chart-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  min-height: 54px;
}
.chart-summary > div {
  min-width: 0;
}
.summary-caption {
  display: block;
  font-size: 10px;
  color: var(--muted);
  margin-bottom: 5px;
  letter-spacing: 0.035em;
}
.chart-summary strong {
  display: block;
  font-size: clamp(18px, 5vw, 26px);
  line-height: 1.2;
  font-weight: 750;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
.chart-summary .summary-positive {
  color: light-dark(#267748, #8ad9a4);
}
.chart-summary .summary-negative {
  color: light-dark(#b23c4d, #f29ba8);
}
.trend-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  padding: 6px 8px;
  border-radius: 999px;
  color: var(--chart-trend);
  background: color-mix(in srgb, var(--chart-trend) 12%, transparent);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.trend-pill svg {
  width: 14px;
  height: 14px;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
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
  border-radius: 12px;
  background: radial-gradient(
    ellipse at 50% 100%,
    color-mix(in srgb, var(--chart-trend) 5%, transparent),
    transparent 75%
  );
}
svg {
  display: block;
  width: 100%;
  height: 200px;
  touch-action: pan-y;
}
text {
  font-size: 9px;
  fill: var(--muted);
  font-variant-numeric: tabular-nums;
}
.grid {
  stroke: var(--hairline);
  stroke-width: 1;
  stroke-dasharray: 2 5;
  opacity: 0.65;
}
.reference-line {
  stroke: var(--muted);
  stroke-dasharray: 4 5;
  opacity: 0.3;
}
.chart-line {
  stroke-linecap: round;
  stroke-linejoin: round;
  animation: chart-appear 350ms ease-out both;
}
.single-line {
  filter: drop-shadow(0 2px 4px color-mix(in srgb, var(--chart-trend) 25%, transparent));
}
.selected-point {
  stroke: var(--surface);
  stroke-width: 2;
}
.plot-svg:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  border-radius: 12px;
}
.chart-extremes {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 2px 0 14px;
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.chart-extremes b {
  color: var(--text);
  font-weight: 600;
  margin-left: 4px;
}
.cursor {
  stroke: var(--chart-trend);
  stroke-dasharray: 3 4;
  opacity: 0.65;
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
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 3px;
  padding: 4px;
  border: 1px solid var(--hairline);
  border-radius: 13px;
  background: var(--surface-2);
  scrollbar-width: thin;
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
  background: var(--surface);
  color: var(--text);
  border-color: var(--hairline);
  box-shadow: 0 2px 7px #00000012;
}
.range-buttons button {
  flex: 1 0 auto;
  border-color: transparent;
  background: transparent;
  white-space: nowrap;
  padding: 6px 9px;
  transition:
    background 150ms,
    color 150ms;
}
.range-buttons button:hover {
  color: var(--text);
}
.range-buttons button:focus-visible,
.chart-legend button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.chart-readout {
  height: 2.8em;
  line-height: 1.4;
  font-size: 11px;
  color: var(--muted);
}
.chart-readout span {
  display: block;
}
.chart-legend {
  font-size: 12px;
  margin-top: 16px;
  padding-top: 6px;
  border-top: 1px solid var(--hairline);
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
@keyframes chart-appear {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chart-line {
    animation: none;
  }
  .range-buttons button {
    transition: none;
  }
}
</style>
