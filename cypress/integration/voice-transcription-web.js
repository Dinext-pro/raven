import { extensions, requestBody, useConversationFixture } from '../support/conversation-extension-fixture'

const editor = '[data-raven-editor] .ProseMirror[contenteditable="true"]'
const draftAction = '[data-testid="raven-voice-draft-transcription"]'
const transcribe = /^(Transcribe voice note|Расшифровать голосовое сообщение)$/
const sendMethod = '/api/method/raven.api.raven_message.send_message_with_attachments'

function mockNativeRecorder(win, take) {
  const track = { addEventListener() {}, stop: Cypress.sinon.spy() }
  take.track = track
  Object.defineProperty(win.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) },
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

  win.AudioContext = class {
    state = 'running'
    resume() { return Promise.resolve() }
    suspend() { return Promise.resolve() }
    createAnalyser() {
      return { getByteTimeDomainData(buffer) { buffer.fill(150) } }
    }
    createMediaStreamSource() { return { connect() {}, disconnect() {} } }
  }

  win.OfflineAudioContext = class {
    async decodeAudioData() {
      return { duration: 2, getChannelData: () => new Float32Array(640).fill(0.1) }
    }
  }
}

function pasteMention(user) {
  cy.get(editor).then(($editor) => {
    const element = $editor[0]
    const { defaultView: win } = element.ownerDocument
    const clipboardData = new win.DataTransfer()
    const mention = element.ownerDocument.createElement('span')
    Object.assign(mention.dataset, { type: 'userMention', id: user, label: user, mentionSuggestionChar: '@' })
    mention.textContent = '@' + user
    clipboardData.setData('text/html', '<p>' + mention.outerHTML + ' </p>')
    element.dispatchEvent(new win.ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
}

function startRecording(mobile, take) {
  if (mobile) {
    cy.get('button[aria-label]').filter('[aria-label="More actions"], [aria-label="Другие действия"], [aria-label="Дополнительные действия"]').filter(':visible').click()
    cy.contains('[role="dialog"] button', /^(Voice note|Голосовое сообщение)$/).click()
  } else {
    cy.get('button[aria-label]').filter('[aria-label="Record voice note"], [aria-label="Записать голосовое сообщение"]').filter(':visible').click()
  }
  cy.wrap(take).should('have.property', 'started', true)
  cy.tick(1250)
  cy.get('button[aria-label]').filter('[aria-label="Stop recording"], [aria-label="Остановить запись"]').filter(':visible').click()
}

describe('Raven native voice transcription on web', { testIsolation: false }, () => {
  const fixture = useConversationFixture('voice-transcription')

  for (const mobile of [false, true]) {
    it((mobile ? 'Mobile' : 'Desktop') + ' inserts private transcription after existing text and mentions', () => {
      const channel = fixture.channel
      const take = {}
      const draft = mobile ? 'Mobile voice draft' : 'Desktop voice draft'
      const transcript = 'Private <b>voice</b> transcript'
      if (mobile) cy.viewport(390, 844)

      cy.intercept('GET', extensions + 'get_dictation_settings', { body: { message: { enabled: true } } })
      cy.intercept('POST', '/api/method/upload_file', {
        body: { message: { name: 'private-voice-draft', file_url: '/private/files/voice-draft.weba', file_size: 22 } },
      }).as('upload')
      cy.intercept('DELETE', '/api/resource/File/private-voice-draft', { body: { message: 'ok' } })
      cy.intercept('POST', extensions + 'start_voice_transcription', {
        body: { message: { status: 'pending', job_id: 'private-job' } },
      }).as('start')
      cy.intercept({ method: 'GET', pathname: extensions + 'get_voice_transcription', query: { job_id: 'private-job' } }, {
        body: { message: { status: 'done', text: transcript } },
      }).as('status')
      cy.intercept('POST', sendMethod).as('send')

      cy.visit(channel.route, { onBeforeLoad: (win) => mockNativeRecorder(win, take) })
      cy.clock(Date.now(), ['Date'])
      cy.get(editor).click()
      pasteMention(fixture.testUser)
      cy.get(editor).type('{end}' + draft)
      startRecording(mobile, take)
      cy.wait('@upload').then(({ request, response }) => {
        expect(response.statusCode).to.eq(200)
        const multipart = typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body)
        expect(multipart).to.match(/name="is_private"\r?\n\r?\n1\b/)
        expect(multipart).not.to.include('name="doctype"')
        expect(multipart).not.to.include('name="docname"')
      })

      cy.get(draftAction).contains('button', transcribe).should('be.enabled').click()
      cy.wait('@start').then((interception) => {
        expect(requestBody(interception)).to.deep.equal({ channel_id: channel.name, file_id: 'private-voice-draft' })
      })
      cy.wait('@status')
      cy.get(draftAction).should('contain.text', transcript)
      cy.get(draftAction).find('b').should('not.exist')
      cy.get('@send.all').should('have.length', 0)
      cy.get(draftAction).contains('button', /^(Insert into message|Вставить в сообщение)$/).click()

      cy.get(editor).should('contain.text', draft).and('contain.text', transcript)
      cy.get(editor).find('[data-type="userMention"]').should('have.attr', 'data-id', fixture.testUser)
      cy.get('@send.all').should('have.length', 0)
    })
  }

  it('shows the published reply only once beside its original on lookup and reload', () => {
    const channel = fixture.channel
    const speaker = fixture.testUser
    const common = {
      owner: speaker, channel_id: channel.name, _liked_by: '', is_continuation: 0, is_reply: 0,
      is_edited: 0, is_forwarded: 0, is_thread: 0, is_pinned: 0,
    }
    const voice = {
      ...common, name: 'test-voice-note', message_type: 'Voice', creation: '2026-06-07 10:00:00',
      text: '', file: '/private/files/test-voice.weba', json: JSON.stringify({ duration: 2, waveform: [20, 35, 60, 40] }),
    }
    const later = {
      ...common, name: 'test-later-message', message_type: 'Text', creation: '2026-06-07 10:10:00',
      text: '<p>Message sent before transcription</p>',
    }
    const transcript = {
      ...common, name: 'test-voice-reply', message_type: 'Text', creation: '2026-06-08 10:00:00',
      text: '<p>Transcript sent as a normal reply</p>', is_reply: 1, linked_message: voice.name,
      is_bot_message: 1, bot: 'transcription-bot',
      json: JSON.stringify({ voice_transcript: voice.name }),
    }
    let started = false
    let reload = false

    cy.intercept('POST', extensions + 'get_message_card', { body: { message: null } })
    cy.intercept('GET', extensions + 'get_dictation_settings', { body: { message: { enabled: true } } })
    cy.intercept({ method: 'GET', pathname: '/api/method/raven.api.chat_stream.get_messages' }, (request) => {
      request.reply({
        body: { message: { messages: reload ? [voice, later, transcript] : [voice, later] } },
      })
    })
    cy.intercept({ method: 'GET', pathname: extensions + 'get_voice_transcription', query: { message_id: voice.name } }, (request) => {
      request.reply({
        body: { message: started ? { status: 'done', reply_message: transcript.name, message: transcript } : { status: 'idle' } },
      })
    }).as('status')
    cy.intercept('POST', extensions + 'start_voice_transcription', (request) => {
      started = true
      request.reply({ body: { message: { status: 'pending', job_id: 'public-job' } } })
    }).as('start')
    cy.visit(channel.route)

    const voiceRow = () => cy.get('[data-media-root][data-message-id="' + voice.name + '"]').closest('[data-message-row]').parent()
    const assertPlacement = () => {
      voiceRow().next().should('have.attr', 'data-message-id', transcript.name).and('contain.text', 'Transcript sent as a normal reply')
      cy.get('[data-message-id="' + transcript.name + '"]').should('have.length', 1)
      cy.get('[data-message-id="' + transcript.name + '"]').next().should('have.attr', 'data-message-id', later.name)
    }

    cy.wait('@status')
    voiceRow().contains('button', transcribe).click()
    cy.wait('@start').then((interception) => {
      expect(requestBody(interception)).to.deep.equal({ channel_id: channel.name, message_id: voice.name })
    })
    cy.wait('@status')
    assertPlacement()

    cy.then(() => { reload = true })
    cy.reload()
    assertPlacement()
    voiceRow().contains('button', transcribe).should('not.exist')
  })
})
