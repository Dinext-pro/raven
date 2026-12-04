const api = '/api/method/'
const extensions = api + 'raven.api.conversation_extensions.'
const start = '[data-testid="raven-dictation-start"]'
const stop = '[data-testid="raven-dictation-stop"]'
const editor = '[data-raven-editor] .ProseMirror[contenteditable="true"]'
const mention = '<span data-type="userMention" data-id="Administrator" data-label="Administrator" data-mention-suggestion-char="@">@Administrator</span>'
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

function pasteMention() {
  cy.get(editor).then(($editor) => {
    const win = $editor[0].ownerDocument.defaultView
    const clipboardData = new win.DataTransfer()
    clipboardData.setData('text/html', '<p>' + mention + ' </p>')
    $editor[0].dispatchEvent(new win.ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
}

function requestBody(interception) {
  const body = interception.request.body
  return typeof body === 'string' ? Object.fromEntries(new URLSearchParams(body)) : body
}

describe('Raven keeps conversation drafts usable when dictation fails', () => {
  let fixture
  let csrf
  let task

  function call(method, args) {
    return cy.request({
      method: 'POST', url: api + method, body: args,
      headers: { 'X-Frappe-CSRF-Token': csrf },
    }).its('body.message')
  }

  before(() => {
    const password = Cypress.env('adminPassword')
    expect(password, 'local site admin password').to.be.a('string').and.not.be.empty
    cy.loginUpgrade('Administrator', password)
    cy.visit('/raven')
    cy.window().its('csrf_token').then((token) => { csrf = token })
    const subject = 'Raven dictation failure test ' + Date.now()
    cy.then(() => call('frappe.client.insert', { doc: { doctype: 'Task', subject } })).then((created) => {
      task = created.name
      return call('dinext_raven.document_channels.api.create_document_channel', {
        doctype: 'Task', name: task, channel_name: subject, channel_type: 'Private',
      })
    }).then((channel) => { fixture = channel })
  })

  after(() => {
    cy.leaveUpgradeApp()
    if (fixture) call('frappe.client.delete', { doctype: 'Raven Channel', name: fixture.name })
    if (task) call('frappe.client.delete', { doctype: 'Task', name: task })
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
      const enter = isDesk ? '.raven-chat-input textarea' : editor
      const send = api + 'raven.api.raven_message.' + (isDesk ? 'send_message' : 'send_message_with_attachments')
      if (surface === 'mobile web') cy.viewport(390, 844)

      cy.intercept('GET', extensions + 'get_dictation_settings', {
        body: { message: { enabled: true, max_seconds: 30, max_bytes: 1048576 } },
      })
      cy.intercept('POST', extensions + 'transcribe_draft', {
        statusCode, body: { message: 'Speech recognition unavailable' },
      }).as('transcribe')
      cy.intercept('POST', send).as('send')
      cy.visit(isDesk ? '/app/task/' + encodeURIComponent(task) : fixture.route, {
        onBeforeLoad: (win) => stubMicrophone(win, failure, recording),
      })

      if (isDesk) {
        cy.get('.dinext-raven-open-channel').should('be.visible').then(($open) => {
          cy.window().then((win) => {
            cy.stub(win.frappe.realtime, 'doc_subscribe').callsFake((doctype, name) => {
              if (doctype !== 'Raven Channel') win.frappe.realtime.emit('doc_subscribe', doctype, name)
            })
          })
          cy.wrap($open).click()
        })
        cy.get('.raven-channel-header-name').should('contain', fixture.channel_name)
        cy.get(enter).type('@Administrator ' + text)
      } else {
        cy.get(enter).click()
        pasteMention()
        cy.get(enter).find('[data-type="userMention"]').should('have.attr', 'data-id', 'Administrator')
        cy.get(enter).type('{end}' + text)
      }

      cy.get(start).should('be.visible').click()
      if (capturesAudio) {
        cy.get(stop).should('be.visible').then(() => {
          recording.processor.onaudioprocess({
            inputBuffer: { getChannelData: () => new Float32Array(2048).fill(failure === 'silence' ? 0 : 0.2) },
          })
        }).click()
      }
      cy.contains('[role="status"]', failures[failure]).should('be.visible')

      if (callsProvider) {
        cy.wait('@transcribe').its('response.statusCode').should('eq', statusCode)
      } else {
        cy.get('@transcribe.all').should('have.length', 0)
      }
      if (capturesAudio) {
        cy.wrap(recording.track.stop).should('have.been.calledOnce')
      }

      cy.get('@send.all').should('have.length', 0)
      if (isDesk) {
        cy.get(enter).should('have.value', '@Administrator ' + text).type('{enter}')
      } else {
        cy.get(enter).should('contain.text', text)
        cy.get(enter).find('[data-type="userMention"]').should('have.attr', 'data-id', 'Administrator')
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
        expect(content).to.include(isDesk ? '@Administrator' : 'data-type="userMention"')
      })
    })
  }
})
