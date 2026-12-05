import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, watch, nextTick } from 'vue'

function setup(isAdmin, saved) {
  const admin = ref(isAdmin),
    states = new Map(),
    mounted = [],
    cleanups = [],
    storage = new Map()
  if (saved) storage.set('stenbygaard-admin-theme', saved)
  const exports = {}
  vm.runInNewContext(
    ts
      .transpileModule(readFileSync('app/composables/useTheme.ts', 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replaceAll('import.meta.client', 'true'),
    {
      exports,
      useState: (key, init) => {
        if (!states.has(key)) states.set(key, ref(init()))
        return states.get(key)
      },
      useAdmin: () => ({
        admin,
        check: async () => {
          admin.value = false
        },
      }),
      themeForDate: () => 'jul',
      watch: (...args) => {
        const stop = watch(...args)
        cleanups.push(stop)
      },
      onMounted: (fn) => mounted.push(fn),
      onBeforeUnmount: (fn) => cleanups.push(fn),
      localStorage: {
        getItem: (key) => storage.get(key),
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
      },
      document: { addEventListener() {}, removeEventListener() {} },
      window: { addEventListener() {}, removeEventListener() {} },
      setInterval: () => 1,
      clearInterval() {},
      callOnce: async (_key, fn) => fn(),
    },
  )
  return {
    ...exports.useTheme(),
    admin,
    storage,
    mount: async () => {
      for (const fn of mounted) await fn()
      await nextTick()
    },
    cleanup: () => cleanups.forEach((fn) => fn()),
  }
}

test('admin can switch their local theme, automatic restores season and logout removes override', async () => {
  const h = setup(true)
  try {
    await h.mount()
    h.setThemeOverride('halloween')
    await nextTick()
    assert.equal(h.theme.value, 'halloween')
    assert.equal(h.storage.get('stenbygaard-admin-theme'), 'halloween')
    h.setThemeOverride('auto')
    await nextTick()
    assert.equal(h.theme.value, 'jul')
    h.setThemeOverride('normal')
    await nextTick()
    h.admin.value = false
    await nextTick()
    assert.equal(h.theme.value, 'jul')
  } finally {
    h.cleanup()
  }
})

test('stored overrides require admin and invalid values fall back to automatic', async () => {
  for (const [admin, saved] of [
    [false, 'halloween'],
    [null, 'normal'],
    [true, 'unknown'],
  ]) {
    const h = setup(admin, saved)
    try {
      await h.mount()
      assert.equal(h.theme.value, 'jul')
    } finally {
      h.cleanup()
    }
  }
  const h = setup(true, 'paaske')
  try {
    await h.mount()
    assert.equal(h.theme.value, 'paaske')
  } finally {
    h.cleanup()
  }
})
