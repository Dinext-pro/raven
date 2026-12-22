import { extensions, openDeskWidget, requestBody, useConversationFixture } from '../support/conversation-extension-fixture'

const editor = '.raven-chat textarea'
const voiceAction = (action) => '[data-testid="raven-desk-voice-' + action + '"]'
const messageRow = (id) => cy.get('.raven-chat [data-message-id="' + id + '"]')
const sendMethod = '/api/method/raven.api.raven_message.send_message_with_attachments'
const streamMethod = '/api/method/raven.api.raven_message.get_messages_with_dates'

function fakeRecorder(win, take) {
  const track = { stop: Cypress.sinon.spy() }
  take.stopTrack = track.stop
  const fetch = win.fetch.bind(win)
  win.fetch = (input, options) => {
    if (input === '/api/method/upload_file' && options?.body instanceof win.FormData) {
      take.upload = { fields: Array.from(options.body.keys()), private: options.body.get('is_private') }
    }
    return fetch(input, options)
  }
  Object.defineProperty(win.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [track] }) },
  })
  win.MediaRecorder = class {
    static isTypeSupported(type) { return type === 'audio/webm' }
    state = 'inactive'
    mimeType = 'audio/webm'

    start() { this.state = 'recording'; take.started = true }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new win.Blob(['synthetic recording'], { type: this.mimeType }) })
      this.onstop?.()
    }
  }
}

const statusRequest = (query) => ({ method: 'GET', pathname: extensions + 'get_voice_transcription', query })
const stubSettings = () => cy.intercept('GET', '**' + extensions + 'get_dictation_settings*', {
  body: { message: { enabled: true } },
})

describe('Raven voice transcription on Desk', { testIsolation: false }, () => {
  const fixture = useConversationFixture('desk-native-voice')

  it('inserts a private transcript without sending and sends a native Voice only on request', () => {
    const channel = fixture.channel
    const take = {}
    const typed = 'Existing Desk draft @teammate'
    const transcript = 'Private transcript with <b>literal text</b>.'
    stubSettings()
    cy.intercept('POST', '/api/method/upload_file', {
      body: { message: { name: 'private-desk-voice', file_url: '/private/files/desk-voice.weba', file_size: 19 } },
    }).as('upload')
    cy.intercept('POST', extensions + 'start_voice_transcription', {
      body: { message: { status: 'pending', job_id: 'desk-private-job' } },
    }).as('start')
    cy.intercept(statusRequest({ job_id: 'desk-private-job' }), {
      body: { message: { status: 'done', text: transcript } },
    }).as('status')
    cy.intercept('POST', sendMethod, { body: { message: [{ name: 'sent-desk-voice', message_type: 'Voice' }] } }).as('send')
    cy.visit('/app/dinext', { onBeforeLoad: (win) => fakeRecorder(win, take) })
    cy.clock(Date.now(), ['Date'])
    openDeskWidget(channel)

    cy.get(editor).type(typed)
    cy.get(voiceAction('record')).click()
    cy.wrap(take).should('have.property', 'started', true)
    cy.tick(1250)
    cy.get(voiceAction('stop')).click()
    cy.get(voiceAction('review')).find('audio').should('have.attr', 'src').and('match', /^blob:/)
    cy.wrap(take).should(({ stopTrack }) => expect(stopTrack).to.have.been.called)
    cy.get(voiceAction('transcribe')).click()
    cy.wait('@upload')
    cy.wrap(take).its('upload').should('deep.equal', { fields: ['file', 'is_private'], private: '1' })
    cy.wait('@start').then((interception) => {
      expect(requestBody(interception)).to.deep.equal({ channel_id: channel.name, file_id: 'private-desk-voice' })
    })
    cy.wait('@status')
    cy.get(voiceAction('review')).should('contain.text', transcript).find('b').should('not.exist')
    cy.get('@send.all').should('have.length', 0)

    cy.get(voiceAction('insert')).click()
    cy.get(editor).should('have.value', typed + ' ' + transcript)
    cy.get('@send.all').should('have.length', 0)

    cy.get(voiceAction('send')).click()
    cy.wait('@send').then((interception) => {
      const sent = requestBody(interception)
      const files = typeof sent.files === 'string' ? JSON.parse(sent.files) : sent.files
      expect(sent.channel_id).to.eq(channel.name)
      expect(sent.client_id).to.be.a('string').and.not.be.empty
      expect(files).to.deep.equal([{
        file_url: '/private/files/desk-voice.weba', file_size: 19, voice: { duration: 1.25, waveform: [] },
      }])
    })
    cy.get(editor).should('have.value', typed + ' ' + transcript)
  })

  it('places the ordinary published reply after the player before later messages and after reload', () => {
    const channel = fixture.channel
    const baseline = { owner: fixture.testUser, channel_id: channel.name, is_reply: 0, is_continuation: 0 }
    const note = {
      ...baseline, name: 'desk-voice-source', message_type: 'Voice', creation: '2026-06-07 10:00:00',
      file: '/private/files/desk-source.weba', json: { duration: 2, waveform: [] },
    }
    const next = {
      ...baseline, name: 'desk-voice-next', message_type: 'Text', creation: '2026-06-07 10:05:00',
      text: '<p>Later Desk message</p>',
    }
    const reply = {
      ...baseline, name: 'desk-voice-reply', message_type: 'Text', creation: '2026-06-08 10:00:00',
      linked_message: note.name, is_reply: 1, is_bot_message: 1, bot: 'test-transcription-bot',
      json: JSON.stringify({ voice_transcript: note.name }),
      text: '<p>Ordinary published Desk transcript</p>',
    }
    let started = false
    let published = false
    const block = (data) => ({ block_type: 'message', data })

    stubSettings()
    cy.intercept('GET', '**' + extensions + 'get_message_card*', { body: { message: null } })
    cy.intercept({ method: 'POST', pathname: streamMethod }, (request) => {
      const message = [{ block_type: 'date', data: '2026-06-07' }, block(note), block(next)]
      if (published) message.push({ block_type: 'date', data: '2026-06-08' }, block(reply))
      request.reply({ body: { message } })
    })
    cy.intercept('POST', extensions + 'start_voice_transcription', (request) => {
      started = true
      request.reply({ body: { message: { status: 'pending', job_id: 'desk-public-job' } } })
    }).as('start')
    cy.intercept(statusRequest({ message_id: note.name }), (request) => {
      request.reply({ body: {
        message: started ? { status: 'done', reply_message: reply.name, message: reply } : { status: 'idle' },
      } })
    }).as('status')

    const assertPlacement = () => {
      messageRow(note.name).find('audio[controls]').should('have.attr', 'src', note.file)
      messageRow(note.name).next().should('have.attr', 'data-message-id', reply.name)
        .and('contain.text', 'Ordinary published Desk transcript')
      messageRow(reply.name).should('have.length', 1).next().should('have.attr', 'data-message-id', next.name)
    }

    cy.visit('/app/dinext')
    openDeskWidget(channel)
    messageRow(note.name).find(voiceAction('transcribe-message')).click()
    cy.wait('@start').then((interception) => {
      expect(requestBody(interception)).to.deep.equal({ channel_id: channel.name, message_id: note.name })
    })
    assertPlacement()

    cy.then(() => { published = true })
    cy.visit('/app/dinext', { retryOnStatusCodeFailure: true, timeout: 120000 })
    openDeskWidget(channel)
    assertPlacement()
    messageRow(note.name).find(voiceAction('transcribe-message')).should('not.exist')
  })
})
