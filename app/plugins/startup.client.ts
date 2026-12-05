export default defineNuxtPlugin((app) => {
  app.hook('app:mounted', () => {
    window.dispatchEvent(new Event('stenbygaard:mounted'))
  })
})
