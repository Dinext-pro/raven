const api = '/api/method/'
export const extensions = api + 'raven.api.conversation_extensions.'

export function useConversationFixture(label) {
  const testUser = Cypress.env('dictationUser')
  let csrf
  let channel

  function call(method, args) {
    return cy.request({
      method: 'POST', url: api + method, body: args,
      headers: { 'X-Frappe-CSRF-Token': csrf },
    }).its('body.message')
  }

  before(() => {
    const password = Cypress.env('dictationPassword')
    const subjectPrefix = Cypress.env('dictationSubject')
    const project = Cypress.env('dictationProject')
    expect(Boolean(testUser && password && subjectPrefix && project), 'fixture from cypress/run-dictation-failures.sh').to.eq(true)
    const subject = subjectPrefix + ' ' + label
    cy.task('ravenUiPhase', label + ': sign in')
    cy.loginUpgrade(testUser, password)
    cy.visit('/raven')
    cy.window().its('csrf_token').then((token) => { csrf = token })
    cy.then(() => call('frappe.client.insert', { doc: { doctype: 'Task', subject, project } })).then((task) => {
      expect(task.project, 'QA fixture project').to.eq(project)
      return call('dinext_raven.document_channels.api.create_document_channel', {
        doctype: 'Task', name: task.name, channel_name: subject, channel_type: 'Private',
      })
    }).then((value) => { channel = value })
    cy.task('ravenUiPhase', label + ': fixture channel ready')
  })

  after(() => cy.leaveUpgradeApp())

  return { testUser, call, get channel() { return channel } }
}

export function openDeskWidget(channel) {
  cy.window().its('frappe.boot.show_raven_chat_on_desk').should('be.ok')
  cy.get('.raven-chat .raven-logo').should('be.visible').click()
  cy.contains('.raven-chat .raven-channel-list-item', channel.channel_name).click()
  cy.get('.raven-chat .raven-content-container').should('have.attr', 'data-channel', channel.name)
}

export function requestBody(interception) {
  const body = interception.request.body
  return typeof body === 'string' ? Object.fromEntries(new URLSearchParams(body)) : body
}
