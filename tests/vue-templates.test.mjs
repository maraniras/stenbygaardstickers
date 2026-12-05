import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse, compileTemplate } from '@vue/compiler-sfc'

test('all Vue templates parse after formatting, including event handlers', () => {
  const errors = []
  for (const entry of readdirSync('app', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.vue')) continue
    const path = join(entry.parentPath ?? entry.path, entry.name)
    const parsed = parse(readFileSync(path, 'utf8'))
    for (const error of parsed.errors) errors.push(`${path}: ${error.message}`)
    if (parsed.descriptor.template) {
      const compiled = compileTemplate({
        source: parsed.descriptor.template.content,
        filename: path,
        id: 'template-check',
        compilerOptions: { expressionPlugins: ['typescript'] },
      })
      for (const error of compiled.errors) errors.push(`${path}: ${error.message ?? error}`)
    }
  }
  assert.deepEqual(errors, [])
})
