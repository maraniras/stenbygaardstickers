<script setup lang="ts">
import { useId } from 'vue'
withDefaults(
  defineProps<{ level?: number; variant?: number; lost?: boolean; hideStatusMark?: boolean }>(),
  {
    level: 0,
    variant: 0,
    lost: false,
    hideStatusMark: false,
  },
)
const id = useId().replaceAll(':', '')
</script>
<template>
  <svg
    class="split-art"
    :class="{ spoiled: lost }"
    viewBox="0 0 220 230"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <radialGradient
        :id="`${id}-vanilla`"
        cx=".3"
        cy=".2"
        r=".9"
      >
        <stop stop-color="#fff9de" />
        <stop
          offset=".55"
          stop-color="#ffdfa0"
        />
        <stop
          offset="1"
          stop-color="#c98d4b"
        />
      </radialGradient>
      <radialGradient
        :id="`${id}-pink`"
        cx=".3"
        cy=".2"
        r=".9"
      >
        <stop stop-color="#ffe0eb" />
        <stop
          offset=".55"
          stop-color="#f58eaf"
        />
        <stop
          offset="1"
          stop-color="#be426b"
        />
      </radialGradient>
      <radialGradient
        :id="`${id}-choc`"
        cx=".3"
        cy=".2"
        r=".9"
      >
        <stop stop-color="#c78b6d" />
        <stop
          offset=".6"
          stop-color="#8d4a39"
        />
        <stop
          offset="1"
          stop-color="#4e2930"
        />
      </radialGradient>
      <linearGradient
        :id="`${id}-banana`"
        x1="30"
        y1="70"
        x2="150"
        y2="160"
        gradientUnits="userSpaceOnUse"
      >
        <stop stop-color="#fff7ad" />
        <stop
          offset=".4"
          stop-color="#ffd954"
        />
        <stop
          offset=".8"
          stop-color="#e8a726"
        />
        <stop
          offset="1"
          stop-color="#b96e17"
        />
      </linearGradient>
      <linearGradient
        :id="`${id}-glass`"
        x1="50"
        y1="160"
        x2="175"
        y2="190"
        gradientUnits="userSpaceOnUse"
      >
        <stop
          stop-color="#b9f1f3"
          stop-opacity=".9"
        />
        <stop
          offset=".2"
          stop-color="#43a5ae"
          stop-opacity=".7"
        />
        <stop
          offset=".55"
          stop-color="#175f77"
          stop-opacity=".9"
        />
        <stop
          offset=".8"
          stop-color="#76c9d2"
          stop-opacity=".8"
        />
        <stop
          offset="1"
          stop-color="#c6f5f2"
        />
      </linearGradient>
      <linearGradient
        :id="`${id}-cherry`"
        x1="104"
        y1="40"
        x2="125"
        y2="60"
        gradientUnits="userSpaceOnUse"
      >
        <stop stop-color="#ff6d80" />
        <stop
          offset=".5"
          stop-color="#ea274e"
        />
        <stop
          offset="1"
          stop-color="#9d1838"
        />
      </linearGradient>
    </defs>
    <ellipse
      cx="110"
      cy="213"
      rx="78"
      ry="9"
      fill="#000"
      opacity=".15"
    />
    <g class="dessert-body">
      <path
        d="M37 99C18 116 37 162 89 165C47 146 40 122 42 100Z"
        :fill="`url(#${id}-banana)`"
        stroke="#d9972c"
        stroke-width="1.5"
      />
      <path
        d="M38 107C33 126 47 148 76 157"
        stroke="#fff6b8"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path
        d="M177 85C201 115 176 163 134 165C165 145 179 116 174 88Z"
        :fill="`url(#${id}-banana)`"
        stroke="#d9972c"
        stroke-width="1.5"
      />
      <path
        d="M179 96C187 117 174 145 153 156"
        stroke="#fff6b8"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path
        d="M171 87L175 82L180 86L179 94"
        fill="#795435"
      />
      <g class="scoop">
        <path
          d="M72 154C51 156 42 144 47 132C41 112 57 94 76 94C96 94 112 112 108 131C118 146 99 158 89 151C83 157 76 157 72 154Z"
          :fill="`url(#${id}-${variant === 1 ? 'choc' : 'pink'})`"
        />
        <path
          d="M54 120C58 107 69 102 81 104"
          stroke="#fff"
          stroke-opacity=".33"
          stroke-width="5"
          stroke-linecap="round"
        />
        <path
          d="M132 153C112 158 100 146 106 133C102 113 115 97 136 96C156 96 173 113 168 132C176 145 160 159 149 153C141 158 136 156 132 153Z"
          :fill="`url(#${id}-${variant === 2 ? 'pink' : 'choc'})`"
        />
        <path
          d="M117 119C122 107 134 105 145 108"
          stroke="#fff"
          stroke-opacity=".24"
          stroke-width="5"
          stroke-linecap="round"
        />
        <path
          d="M93 133C74 135 66 122 71 110C67 91 81 74 101 73C122 70 141 88 136 108C145 121 130 136 119 130C108 138 101 135 93 133Z"
          :fill="`url(#${id}-vanilla)`"
        />
        <path
          d="M80 99C85 87 95 83 107 85"
          stroke="#fffdf0"
          stroke-width="5"
          stroke-linecap="round"
        />
      </g>
      <g
        v-if="level >= 1"
        class="topping-layer"
      >
        <path
          d="M73 105C73 88 85 77 103 77C119 77 131 88 134 100C121 94 122 108 116 110C108 112 111 99 104 99C96 98 99 119 91 119C83 118 89 103 82 104Z"
          fill="#66332c"
        />
        <path
          d="M85 86C92 81 103 80 114 84"
          stroke="#b77a4e"
          stroke-width="3"
          stroke-linecap="round"
        />
      </g>
      <g
        v-if="level >= 2"
        class="topping-layer"
        stroke-linecap="round"
        stroke-width="4"
      >
        <path
          d="M64 123L68 127M137 119L142 116M110 90L114 94"
          stroke="#ffe17b"
        />
        <path
          d="M87 128L90 124M130 136L135 139M92 88L96 86"
          stroke="#7fe1c5"
        />
        <path
          d="M59 139L64 137M153 129L154 134M118 121L123 120"
          stroke="#ffafd3"
        />
      </g>
      <g
        v-if="level >= 3"
        class="topping-layer"
      >
        <path
          d="M89 79C81 73 91 66 95 63C88 58 99 52 106 48C101 43 109 34 115 31C111 42 124 44 120 52C133 61 125 67 124 69C136 78 125 87 113 84C104 88 95 85 89 79Z"
          fill="#fff9e9"
        />
        <path
          d="M100 65C107 69 118 68 123 64M98 76C107 80 119 79 126 76"
          stroke="#e9d8b8"
          stroke-width="2.5"
          stroke-linecap="round"
        />
      </g>
      <g
        v-if="level >= 4"
        class="topping-layer"
      >
        <path
          d="M139 115L155 48L171 52L155 119Z"
          fill="#e6b570"
          stroke="#b98043"
          stroke-width="2"
        />
        <path
          d="M151 62L167 65M149 74L164 77M146 86L161 89M143 98L158 101M160 51L145 115"
          stroke="#b98043"
          stroke-width="1.6"
        />
      </g>
      <g
        v-if="level >= 5"
        class="topping-layer"
      >
        <path
          d="M113 47C111 30 121 23 130 22"
          stroke="#547547"
          stroke-width="3"
          stroke-linecap="round"
        />
        <path
          d="M119 31C125 18 139 20 141 23C135 32 126 34 119 31Z"
          fill="#78a758"
        />
        <path
          d="M112 43C98 36 96 60 112 63C129 63 130 39 116 42Z"
          :fill="`url(#${id}-cherry)`"
        />
        <ellipse
          cx="107"
          cy="48"
          rx="3.5"
          ry="2.5"
          fill="#fff"
          opacity=".75"
        />
      </g>
      <ellipse
        cx="110"
        cy="208"
        rx="32"
        ry="5"
        fill="#a2d9dd"
        opacity=".75"
      />
      <path
        d="M105 182H115L117 203L133 207H87L103 203Z"
        :fill="`url(#${id}-glass)`"
      />
      <path
        d="M28 148H192C188 172 158 189 111 190C64 190 35 174 28 148Z"
        :fill="`url(#${id}-glass)`"
        stroke="#b9e8e7"
        stroke-opacity=".6"
        stroke-width="1.5"
      />
      <ellipse
        cx="110"
        cy="148"
        rx="82"
        ry="9"
        fill="#aedbd8"
        fill-opacity=".4"
        stroke="#d3f3ec"
        stroke-width="2"
      />
      <path
        d="M44 159C54 170 69 177 84 179"
        stroke="#e5fffa"
        stroke-opacity=".65"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path
        d="M154 177L166 159M138 182L143 162M111 184V164"
        stroke="#c2ece8"
        stroke-opacity=".2"
        stroke-width="2"
        stroke-linecap="round"
      />
    </g>
    <g
      v-if="lost && !hideStatusMark"
      class="spoil-mark"
    >
      <circle
        cx="174"
        cy="76"
        r="19"
        fill="#442a38"
        stroke="#ee879c"
        stroke-width="2"
      />
      <path
        d="M168 70L180 82M180 70L168 82"
        stroke="#ffa9b9"
        stroke-width="4"
        stroke-linecap="round"
      />
    </g>
  </svg>
</template>
<style scoped>
.split-art {
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 7px 7px #00000018);
}
.spoiled .dessert-body {
  filter: grayscale(0.85);
  opacity: 0.48;
}
.topping-layer {
  transform-origin: 50% 65%;
  animation: topping-arrive 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
}
@keyframes topping-arrive {
  from {
    opacity: 0;
    transform: translateY(-14px) scale(0.8);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .topping-layer {
    animation: none;
  }
}
</style>
