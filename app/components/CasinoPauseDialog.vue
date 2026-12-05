<script setup lang="ts">
defineEmits<{ close: [] }>()
</script>
<template>
  <AppDialog
    label="Trænger du til en pause?"
    centered
    @close="$emit('close')"
  >
    <div class="casino-pause">
      <AppCloseButton
        class="close"
        label="Luk"
        @click="$emit('close')"
      />
      <div class="pause-image">
        <img
          src="/games/casino/rofus-pause.png"
          alt="ROFUS · pause"
          width="1300"
          height="196"
        />
      </div>
      <h2>Trænger du til en pause?</h2>
      <p>
        Dagens casinosaldo er væk. Huset takker for din donation. Måske du bare skal indse, at du er
        elendig til at gamble, og du burde stoppe. Men vi ses nok igen i morgen, når du har
        overbevist dig selv om, at du bare havde en dårlig dag.
      </p>
      <button
        class="btn"
        @click="$emit('close')"
      >
        Okay, jeg tager en pause
      </button>
    </div>
  </AppDialog>
</template>
<style scoped>
.casino-pause {
  position: relative;
  padding: 60px 24px 24px;
  text-align: center;
}
.close {
  position: absolute;
  top: 14px;
  right: 14px;
}
.pause-image {
  padding: 14px 12px;
  margin-bottom: 24px;
  border-radius: 14px;
  background: #fff;
}
img {
  display: block;
  width: 100%;
  height: auto;
}
h2 {
  font-size: 24px;
  line-height: 1.2;
  margin-bottom: 14px;
}
p {
  color: var(--muted);
  line-height: 1.6;
  margin-bottom: 24px;
}
.btn {
  width: 100%;
}
</style>
