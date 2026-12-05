<script setup lang="ts">
import type { Release } from '../utils/changelog'
defineProps<{ release: Release }>()
</script>
<template>
  <div class="release-notes">
    <template v-if="release.sections?.length">
      <section
        v-for="section in release.sections"
        :key="section.title"
      >
        <h3>{{ section.title }}</h3>
        <p v-if="section.intro"><ReleaseText :text="section.intro" /></p>
        <ul>
          <li
            v-for="(item, index) in section.items"
            :key="index"
          >
            <ReleaseText :text="typeof item === 'string' ? item : item.text" />
            <ul v-if="typeof item !== 'string' && item.children.length">
              <li
                v-for="child in item.children"
                :key="child"
              >
                <ReleaseText :text="child" />
              </li>
            </ul>
          </li>
        </ul>
        <ReleaseBadges
          v-if="section.badges?.length"
          :ids="section.badges"
        />
      </section>
    </template>
    <ul v-else>
      <li
        v-for="note in release.notes"
        :key="note"
      >
        <ReleaseText :text="note" />
      </li>
    </ul>
  </div>
</template>
<style scoped>
.release-notes {
  margin: 14px 0 20px;
  font-size: 14px;
  line-height: 1.6;
}
section + section {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--hairline);
}
h3 {
  margin: 0 0 8px;
  font-size: 17px;
  line-height: 1.3;
  color: var(--text);
}
p {
  margin: 0 0 12px;
}
ul {
  margin: 0;
  padding-left: 20px;
}
li {
  margin: 8px 0;
}
li::marker {
  color: var(--accent);
}
li > ul {
  margin-top: 5px;
}
li > ul > li {
  margin: 5px 0;
  color: var(--muted);
}
</style>
