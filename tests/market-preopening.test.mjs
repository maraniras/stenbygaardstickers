import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { compile, createSSRApp, ref, computed } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { setup } from './helpers/economy-harness.mjs'

const opening = '2026-12-10T07:00:00.000Z'
const start = Date.parse(opening)
const modules = setup()
const { api } = modules
const hours = modules.load('shared/utils/market-hours.ts')

test('48-hour preview starts at the exact instant and ends at launch, including DST', () => {
  for (const date of [opening, '2026-03-30T06:00:00Z', '2026-10-26T07:00:00Z']) {
    const at = Date.parse(date)
    assert.equal(api.marketPreopeningPreview(date, at - 48 * 3600000 - 1), false)
    assert.equal(api.marketPreopeningPreview(date, at - 48 * 3600000), true)
    assert.equal(api.marketPreopeningPreview(date, at - 1), true)
    assert.equal(api.marketPreopeningPreview(date, at), false)
    assert.equal(api.marketPreopeningPreview(date, at + 86400000), false)
  }
  for (const date of [null, undefined, 'invalid'])
    assert.equal(api.marketPreopeningPreview(date, start), false)
})

async function openingHtml(props, now) {
  props = {
    loading: false,
    demo: false,
    hideOpenStatus: false,
    pausedAt: null,
    quoteAt: null,
    ...props,
  }
  const source = readFileSync('app/components/MarketOpening.vue', 'utf8')
  const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const template = source.match(/<template>([\s\S]*?)<\/template>\s*<style/)[1]
  const clock = class extends Date {
    static now() {
      return now
    }
  }
  const context = vm.createContext({
    require: (path) => (path.includes('market-hours') ? hours : api),
    defineProps: () => props,
    ref,
    computed,
    Date: clock,
    onMounted: () => {},
    onBeforeUnmount: () => {},
  })
  vm.runInContext(
    ts.transpileModule(
      script +
        '\n globalThis.view = { props, clock, launched, preopening, open, reopening, countdown };',
      {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      },
    ).outputText,
    Object.assign(context, { exports: {} }),
  )
  const countdownSource = readFileSync('app/components/MarketLaunchCountdown.vue', 'utf8')
  const countdownTemplate = countdownSource.match(/<template>([\s\S]*?)<\/template>/)[1]
  const app = createSSRApp({
    setup: () => ({ ...props, ...context.view }),
    render: compile(template),
  })
  app.component('AppLoading', { props: ['label'], template: '<p role="status">{{ label }}</p>' })
  app.component('MarketLaunchCountdown', { props: ['parts'], render: compile(countdownTemplate) })
  return renderToString(app)
}

test('unscheduled and distant launches explain the preview; 48-hour view is orange with countdown only', async () => {
  const unscheduled = await openingHtml({ opensAt: null }, start - 72 * 3600000)
  assert.match(unscheduled, /48 timer før åbningen/)
  assert.doesNotMatch(unscheduled, /role="timer"/)
  const distant = await openingHtml({ opensAt: opening }, start - 72 * 3600000)
  assert.match(distant, /market-launch/)
  assert.match(distant, /role="timer"/)
  const preview = await openingHtml({ opensAt: opening }, start - 24 * 3600000)
  assert.match(preview, /is-closed/)
  assert.match(preview, /Bananbørsen er lukket/)
  assert.match(preview, /role="timer"/)
  assert.doesNotMatch(preview, /Du kan købe|Planlagt åbning|Kurser opdateret|Begynd at spare/)
})

test('countdown disappears permanently at launch, including later daily closures and pauses', async () => {
  for (const [at, pausedAt] of [
    [start, null],
    [start + 13 * 3600000, null],
    [start + 60000, opening],
  ]) {
    const html = await openingHtml({ opensAt: opening, quoteAt: opening, pausedAt }, at)
    assert.doesNotMatch(html, /role="timer"/)
    assert.match(html, /Bananbørsen er (åben|lukket|sat på pause)/)
  }
})

test('real buy, sell and quote endpoints remain closed throughout the preview without spending or advancing prices', async () => {
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [start - 24 * 3600000]))
    }
    static now() {
      return start - 24 * 3600000
    }
  }
  const h = setup(false, ['server/domains/market/market-engine.ts'], Clock)
  const a = h.api
  h.storage.set('market:config', {
    revision: 1,
    opensAt: opening,
    companies: [
      { id: 'real', ticker: 'REAL', name: 'Firma', risk: 'low', initialPrice: 20, logo: null },
    ],
  })
  Object.assign(a, {
    defineEventHandler: (fn) => fn,
    setHeader: () => {},
    economyUser: async () => ({ user: { name: 'Anna' } }),
    readBody: async (event) => event.body,
  })
  await a.mutateEconomy('Anna', (record) => {
    record.balance = 1000
  })
  const before = JSON.stringify(await a.readEconomy('Anna'))
  for (const route of ['quote', 'trade']) {
    const handler = h.load(`server/api/market/${route}.post.ts`).default
    for (const side of ['buy', 'sell']) {
      await assert.rejects(
        () =>
          handler({
            body: {
              id: 'preopening-blocked-trade',
              companyId: 'real',
              side,
              quantity: 1,
              price: 20,
            },
          }),
        (error) => error.statusCode === 409,
      )
    }
  }
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), before)
  assert.equal(await a.readMarketEngine(), null)
})

test('loading a market snapshot never flashes a false coming-soon or open status', async () => {
  for (const opensAt of [null, opening]) {
    const html = await openingHtml({ loading: true, opensAt }, start + 3600000)
    assert.match(html, /Henter Bananbørsen/)
    assert.doesNotMatch(html, /åbner snart|er åben|er lukket|spare dine bananer/)
  }
  assert.match(await openingHtml({ loading: false, opensAt: null }, start), /åbner snart/)
})
