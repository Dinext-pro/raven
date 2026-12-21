module.exports = {
  defaultCommandTimeout: 30000,
  pageLoadTimeout: 90000,
  video: false,
  viewportWidth: 1440,
  viewportHeight: 1000,
  e2e: {
    specPattern: 'cypress/integration/**/*.js',
    supportFile: 'cypress/support/e2e.js',
    includeShadowDom: true,
    setupNodeEvents(on) {
      if (process.env.RAVEN_CONVERSATION_TESTS === '1') {
        on('task', {
          ravenUiPhase(message) {
            console.log('Raven UI:', message)
            return null
          },
        })
        on('after:run', (results) => {
          if (!results?.totalTests || results.totalSkipped || results.totalPending) {
            throw new Error('Raven conversation suite did not execute every selected test')
          }
        })
      }
    },
  },
}
