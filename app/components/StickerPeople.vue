<script setup lang="ts">
const props = defineProps<{ names: string[] }>()
const people = computed(() => {
  const seen = new Set<string>()
  return props.names
    .map((name) => name.trim())
    .filter((name) => {
      const key = name.normalize('NFC').toLocaleLowerCase('da')
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
})
const label = computed(() => `Sat op af ${people.value.join(', ')}`)
const visible = computed(() => people.value.slice(0, 3))
const extra = computed(() => Math.max(0, people.value.length - 3))
</script>
<template>
  <span
    v-if="people.length"
    class="sticker-people"
    role="img"
    :aria-label="label"
    :title="label"
  >
    <UserAvatar
      v-for="(name, index) in visible"
      :key="name"
      :name="name"
      class="person"
      :style="{ zIndex: 4 - index }"
      aria-hidden="true"
    />
    <span
      v-if="extra"
      class="extra"
      aria-hidden="true"
      >+{{ extra }}</span
    >
  </span>
</template>
<style scoped>
.sticker-people {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  isolation: isolate;
  padding: 3px;
}
.person,
.extra {
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  box-sizing: border-box;
  background: var(--accent-soft);
  color: var(--text);
  font-size: 12px;
  font-weight: 800;
}
.person + .person {
  margin-left: -7px;
}
.extra {
  margin-left: 4px;
  background: var(--surface);
}
</style>
