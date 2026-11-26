import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const native = createRequire(import.meta.url)
export function outboxSupport(context) {
  context.updateUser ??= async (key, change) => {
    const found = await context.findUser(key)
    if (!found) return
    change(found.user)
    return found.user
  }
  const load = (file, require) => {
    const exports = {}
    vm.runInNewContext(
      ts.transpileModule(readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      { exports, Date, console, ...context, require },
    )
    return exports
  }
  const activity = load('server/utils/activity.ts', native)
  const api = load('server/domains/platform/notification-outbox.ts', (id) =>
    id === 'node:crypto'
      ? native(id)
      : id.includes('activity')
        ? activity
        : { wants: (prefs, type) => prefs?.[type] !== false },
  )
  return {
    ...api,
    queueUserNotifications: (user, messages, ...args) =>
      api.queueUserNotifications(
        user,
        messages.map(({ type, message }) => ({
          type,
          message: { body: '', url: '/mig', ...message },
        })),
        ...args,
      ),
  }
}
