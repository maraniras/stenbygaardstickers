<script setup lang="ts">
defineProps<{ result?: 'good' | 'rotten' }>()
</script>
<template>
  <svg
    viewBox="0 0 140 125"
    fill="none"
    aria-hidden="true"
    class="topping-art"
    :class="result"
  >
    <ellipse
      cx="70"
      cy="111"
      rx="49"
      ry="7"
      fill="currentColor"
      opacity=".08"
    />
    <path
      d="M22 100H118L112 108H28Z"
      fill="#83a8b7"
    />
    <path
      d="M27 101H113"
      stroke="#deeff1"
      stroke-width="3"
      stroke-linecap="round"
    />
    <g
      v-if="!result"
      class="lid"
    >
      <path
        d="M30 96C30 43 110 43 110 96Z"
        fill="currentColor"
        opacity=".12"
      />
      <path
        d="M30 96C30 43 110 43 110 96"
        stroke="#a3c4cf"
        stroke-width="2"
      />
      <path
        d="M38 86C39 72 48 62 57 60"
        stroke="#e7f6f7"
        stroke-opacity=".7"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path
        d="M63 55V49C63 41 77 41 77 49V55"
        stroke="#a3c4cf"
        stroke-width="4"
      />
      <text
        x="70"
        y="87"
        text-anchor="middle"
        fill="currentColor"
        font-size="29"
        font-weight="800"
      >
        ?
      </text>
      <path
        d="M114 35V45M109 40H119M23 51V57M20 54H26"
        stroke="#e6bf71"
        stroke-width="2"
        stroke-linecap="round"
      />
    </g>
    <g
      v-else-if="result === 'good'"
      class="revealed"
    >
      <path
        d="M57 64C55 39 70 22 87 19M83 69C74 42 76 28 87 19"
        stroke="#588d55"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path
        d="M79 32C91 13 113 26 111 28C101 38 90 40 79 32Z"
        fill="#8ac778"
      />
      <path
        d="M55 61C25 45 26 97 53 99C83 98 83 48 59 59Z"
        fill="#ef5471"
        stroke="#b73151"
        stroke-width="2"
      />
      <path
        d="M82 64C58 48 56 98 83 101C113 103 113 51 86 63Z"
        fill="#cf3156"
        stroke="#a1284a"
        stroke-width="2"
      />
      <path
        d="M43 69C44 64 48 63 51 64M73 74C74 68 78 67 82 69"
        stroke="#ffb5c5"
        stroke-width="5"
        stroke-linecap="round"
      />
    </g>
    <g
      v-else
      class="revealed"
    >
      <path
        d="M42 96C23 86 40 62 56 67C52 49 81 46 85 66C105 55 120 81 105 95Z"
        fill="#8d9f59"
        stroke="#627445"
        stroke-width="2"
      />
      <circle
        cx="52"
        cy="81"
        r="7"
        fill="#bbc178"
      />
      <circle
        cx="85"
        cy="75"
        r="9"
        fill="#697c42"
      />
      <path
        d="M53 48C41 36 63 35 52 23M75 41C64 30 87 28 76 15M96 48C85 37 105 35 98 26"
        stroke="#9ab974"
        stroke-width="3"
        stroke-linecap="round"
        opacity=".8"
      />
      <path
        d="M67 87L72 82M72 87L67 82M90 90L95 85M95 90L90 85"
        stroke="#394631"
        stroke-width="2"
        stroke-linecap="round"
      />
    </g>
  </svg>
</template>
<style scoped>
.topping-art {
  width: 112px;
  max-width: 100%;
  height: 112px;
  color: var(--text);
}
.revealed {
  animation: uncover 0.3s ease-out both;
  transform-origin: 50% 80%;
}
@keyframes uncover {
  from {
    opacity: 0;
    transform: scale(0.8) translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .revealed {
    animation: none;
  }
}
</style>
