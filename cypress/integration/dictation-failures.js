const api = '/api/method/'
const extensions = api + 'raven.api.conversation_extensions.'
const start = '[data-testid="raven-dictation-start"]'
const stop = '[data-testid="raven-dictation-stop"]'
const editor = '[data-raven-editor] .ProseMirror[contenteditable="true"]'
const failures = {
  denied: /Could not access the microphone|Нет доступа к микрофону/i,
  unsupported: /This browser cannot record audio here|Запись звука недоступна/i,
  timeout: /Dictation failed|Не удалось распознать речь/i,
  provider: /Dictation failed|Не удалось распознать речь/i,
  silence: /No speech was detected|Речь не распознана/i,
}

function stubMicrophone(win, mode, recording) {
  const getUserMedia = Cypress.sinon.stub()
  recording.microphone = getUserMedia
  recording.track = { stop: Cypress.sinon.spy() }
  if (mode === 'denied') getUserMedia.rejects(new Error('Microphone permission denied'))
  else getUserMedia.resolves({ getTracks: () => [recording.track] })

  Object.defineProperty(win.navigator, 'mediaDevices', {
    configurable: true,
    value: mode === 'unsupported' ? undefined : { getUserMedia },
  })

  win.AudioContext = class {
    state = 'running'
    sampleRate = 48000
    destination = {}

    resume() { return Promise.resolve() }
    close() {
      this.state = 'closed'
      return Promise.resolve()
    }

    createMediaStreamSource() { return { connect() {}, disconnect() {} } }
    createScriptProcessor() {
      recording.processor = { connect() {}, disconnect() {}, onaudioprocess: null }
      return recording.processor
    }
  }
}

function pasteMention(user) {
  cy.get(editor).then(($editor) => {
    const win = $editor[0].ownerDocument.defaultView
    const clipboardData = new win.DataTransfer()
    const mention = win.document.createElement('span')
    Object.assign(mention.dataset, { type: 'userMention', id: user, label: user, mentionSuggestionChar: '@' })
    mention.textContent = '@' + user
    clipboardData.setData('text/html', '<p>' + mention.outerHTML + ' </p>')
    $editor[0].dispatchEvent(new win.ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
}

function openDeskWidget(channel) {
  cy.window().its('frappe.boot.show_raven_chat_on_desk').should('be.ok')
  cy.get('.raven-chat .raven-logo').should('be.visible').click()
  cy.contains('.raven-chat .raven-channel-list-item', channel.channel_name).click()
  cy.get('.raven-chat .raven-content-container').should('have.attr', 'data-channel', channel.name)
}

function requestBody(interception) {
  const body = interception.request.body
  return typeof body === 'string' ? Object.fromEntries(new URLSearchParams(body)) : body
}

// Each scenario reloads its surface, retaining only the test account's fixture session.
describe('Raven keeps conversation drafts usable when dictation fails', { testIsolation: false }, () => {
  let fixture
  let csrf
  const testUser = Cypress.env('dictationUser')

  function call(method, args) {
    return cy.request({
      method: 'POST', url: api + method, body: args,
      headers: { 'X-Frappe-CSRF-Token': csrf },
    }).its('body.message')
  }

  before(() => {
    const password = Cypress.env('dictationPassword')
    const subject = Cypress.env('dictationSubject')
    expect(Boolean(testUser && password && subject), 'fixture from cypress/run-dictation-failures.sh').to.eq(true)
    cy.loginUpgrade(testUser, password)
    cy.visit('/raven')
    cy.window().its('csrf_token').then((token) => { csrf = token })
    cy.then(() => call('frappe.client.insert', { doc: { doctype: 'Task', subject } })).then(({ name }) =>
      call('dinext_raven.document_channels.api.create_document_channel', {
        doctype: 'Task', name, channel_name: subject, channel_type: 'Private',
      }),
    ).then((channel) => { fixture = channel })
  })

  after(() => {
    cy.leaveUpgradeApp()
  })

  const scenarios = [
    { surface: 'desktop web', failure: 'denied' },
    { surface: 'mobile web', failure: 'unsupported' },
    { surface: 'desktop web', failure: 'timeout' },
    { surface: 'mobile web', failure: 'provider' },
    { surface: 'mobile web', failure: 'silence' },
    { surface: 'Desk', failure: 'timeout' },
  ]

  for (const { surface, failure } of scenarios) {
    it(`${surface} keeps the draft and can send it after ${failure}`, () => {
      const isDesk = surface === 'Desk'
      const statusCode = failure === 'provider' ? 502 : 504
      const capturesAudio = ['timeout', 'provider', 'silence'].includes(failure)
      const callsProvider = ['timeout', 'provider'].includes(failure)
      const recording = {}
      const text = `Dictation regression ${surface} ${failure}`
      const scope = isDesk ? '.raven-chat ' : ''
      const enter = isDesk ? scope + '.raven-chat-input textarea' : editor
      const send = api + 'raven.api.raven_message.' + (isDesk ? 'send_message' : 'send_message_with_attachments')
      if (surface === 'mobile web') cy.viewport(390, 844)

      cy.intercept('GET', extensions + 'get_dictation_settings', {
        body: { message: { enabled: true, max_seconds: 30, max_bytes: 1048576 } },
      })
      cy.intercept('POST', extensions + 'transcribe_draft', {
        statusCode, body: { message: 'Speech recognition unavailable' },
      }).as('transcribe')
      cy.intercept('POST', send).as('send')
      cy.visit(isDesk ? '/app' : fixture.route, {
        onBeforeLoad: (win) => stubMicrophone(win, failure, recording),
      })

      if (isDesk) {
        openDeskWidget(fixture)
        cy.get(enter).type('@' + testUser + ' ' + text)
      } else {
        cy.get(enter).click()
        pasteMention(testUser)
        cy.get(enter).find('[data-type="userMention"]').should('have.attr', 'data-id', testUser)
        cy.get(enter).type('{end}' + text)
      }

      cy.get(scope + start).should('be.visible').click()
      if (capturesAudio) {
        cy.get(scope + stop).should('be.visible').then(() => {
          recording.processor.onaudioprocess({
            inputBuffer: { getChannelData: () => new Float32Array(2048).fill(failure === 'silence' ? 0 : 0.2) },
          })
        }).click()
      }
      cy.contains(scope + '[role="status"]', failures[failure]).should('be.visible')

      if (callsProvider) {
        cy.wait('@transcribe').its('response.statusCode').should('eq', statusCode)
      } else {
        cy.get('@transcribe.all').should('have.length', 0)
      }
      if (capturesAudio) {
        cy.then(() => expect(recording.track.stop).to.have.been.calledOnce)
      }

      cy.get('@send.all').should('have.length', 0)
      if (isDesk) {
        cy.get(enter).should('have.value', '@' + testUser + ' ' + text).type('{enter}')
      } else {
        cy.get(enter).should('contain.text', text)
        cy.get(enter).find('[data-type="userMention"]').should('have.attr', 'data-id', testUser)
        cy.get('[data-raven-editor] button').filter(
          '[aria-label="Send message"], [aria-label="Send message silently"], ' +
          '[aria-label="Отправить сообщение"], [aria-label="Отправить без уведомления"]'
        ).filter(':visible').click()
      }
      cy.wait('@send').should((interception) => {
        expect(interception.response.statusCode).to.eq(200)
        const payload = requestBody(interception)
        const content = isDesk ? payload.text : payload.content
        expect(content).to.include(text)
        expect(content).to.include(isDesk ? '@' + testUser : 'data-type="userMention"')
      })
    })
  }
})
