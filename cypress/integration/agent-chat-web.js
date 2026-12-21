import { extensions, requestBody, useConversationFixture } from '../support/conversation-extension-fixture'

const chatButton = '[data-testid="raven-agent-chat"]'
const composer = '[data-raven-editor] .ProseMirror[contenteditable="true"]'
const prompt = 'Review the document <draft>'

describe('Raven agent chat controls', { testIsolation: false }, () => {
  const fixture = useConversationFixture('agent-chat')

  it('shows operations in Raven and inserts an addressed draft through the existing composer', () => {
    const channel = fixture.channel
    const bot = 'test-raven-agent'
    const history = { name: 'agent-message', role: 'assistant', content: 'Earlier agent response', conversation_index: 2 }
    const conversation = { name: 'conversation-one', title: 'First conversation', pinned: 1 }
    const artifact = { name: 'private-artifact', title: 'Report', artifact_type: 'markdown', language: 'markdown' }
    const confirmation = { id: 'confirmation-one', tool: 'review_record', summary: { action: 'Review linked record', sample: 'Exact confirmation context' } }
    const run = { name: 'run-one', status: 'Pending' }
    const running = { name: 'run-two', status: 'Running', preview: 'Partial private answer' }
    const response = {
      enabled: true,
      private_chat: false,
      can_create_project: true,
      active: conversation.name,
      agent: { name: 'agent', title: 'Test agent', bot_user: bot, starter_prompts: [prompt], voice_enabled: true },
      conversations: [conversation],
      projects: [{ name: 'private-project', project_name: 'Review project' }],
      history: [history],
      artifacts: [artifact],
      confirmations: [confirmation],
      events: [run, running],
    }

    cy.intercept({ method: 'GET', pathname: extensions + 'get_agent_chat', query: { channel_id: channel.name } }, (request) => {
      request.reply({ body: { message: response } })
    }).as('window')
    cy.intercept('POST', extensions + 'act_on_agent_chat', (request) => {
      const args = requestBody({ request })
      const payload = JSON.parse(args.payload || '{}')
      expect(args.channel_id).to.eq(channel.name)
      expect(args.bot_user).to.eq(bot)
      expect(args.conversation).to.eq(conversation.name)
      let result = { conversation: conversation.name }
      if (args.operation === 'rename') conversation.title = payload.title
      if (args.operation === 'move') conversation.project = payload.project
      if (args.operation === 'stop') {
        expect(payload.event).to.eq(run.name)
        run.status = 'Denied'
      }
      if (args.operation === 'start_voice') result = { engine: 'litellm_realtime', session_id: 'voice-session', sidecar_ws_path: '/ignored' }
      if (args.operation === 'end_voice') expect(payload.session_id).to.eq('voice-session')
      if (args.operation === 'artifact') result = { ...artifact, content: 'Authorized artifact text' }
      if (args.operation === 'export') {
        result = { file_name: 'report.pdf', mime_type: 'application/pdf', content_base64: 'cmVwb3J0', size: 6, sha256: 'fixture', format: 'pdf' }
      }
      if (args.operation === 'approve_tool') response.confirmations = []
      request.reply({ body: { message: result } })
    }).as('action')
    cy.intercept('POST', '/api/method/raven.api.raven_message.send_message_with_attachments').as('send')

    cy.intercept('GET', '/assets/huf/embed/huf-realtime-voice.js', {
      headers: { 'content-type': 'text/javascript' },
      body: `
        export const supportsSessionActions = true
        export function createHufVoiceCall({ agentName, conversationId, onChange, startSession, endSession }) {
          if (agentName !== 'agent' || conversationId !== 'conversation-one') throw new Error('Unexpected scope')
          const muted = (isMuted) => onChange({
            status: 'live', error: null, isMuted,
            transcript: [{ id: 'caption-1', role: 'agent', text: 'Authenticated call caption', final: true }],
          })
          return {
            async start() {
              const session = await startSession(agentName, conversationId)
              if (session.session_id !== 'voice-session') throw new Error('Unexpected session')
              muted(false)
            },
            async stop() { await endSession(agentName, 'voice-session') },
            mute() { muted(true) }, unmute() { muted(false) },
            dispose() { window.ravenTestVoiceDisposed = true },
          }
        }
      `,
    }).as('voiceModule')


    cy.visit(channel.route)
    cy.wait('@window')
    cy.get(chatButton).should('be.visible').click()
    cy.get('[role="dialog"]').within(() => {
      cy.contains('Earlier agent response').should('be.visible')
      cy.contains('button', /^(Rename|Переименовать)$/).click()
      cy.get('input[aria-label="Title"], input[aria-label="Название"], input[aria-label="Заголовок"]').clear().type('Renamed conversation')
      cy.contains('button', /^(Rename conversation|Переименовать диалог)$/).click()
    })
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('rename'))
    cy.get('[role="dialog"]').contains('option', 'Renamed conversation').should('exist')
    cy.get('[role="dialog"]').find('select[aria-label="Project"], select[aria-label="Проект"]').select('private-project')
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('move'))

    cy.get('[role="dialog"]').contains('[role="tab"]', /^(Runs|Запуски)$/).click()
    cy.get('[role="dialog"]').contains('Partial private answer').should('be.visible')
    cy.get('[role="dialog"]').find('[role="status"][data-status="Pending"]').parent()
      .contains('button', /^(Stop|Остановить|Стоп)$/).click()
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('stop'))

    cy.get('[role="dialog"]').contains('[role="tab"]', /^(Results|Результаты)$/).click()
    cy.get('[role="dialog"]').contains('button', /^(Preview|Предпросмотр|Просмотр|Предварительный просмотр)$/).click()
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('artifact'))
    cy.get('[role="dialog"]').contains('Authorized artifact text').should('be.visible')
    cy.window().then((win) => cy.stub(win.HTMLAnchorElement.prototype, 'click').as('downloadClick'))
    cy.get('[role="dialog"]').contains('button', /^(Download PDF|Скачать PDF)$/).click()
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('export'))
    cy.get('@downloadClick').should('have.been.calledOnce')
    cy.get('[role="dialog"]').contains('Exact confirmation context').should('be.visible')
    cy.get('[role="dialog"]').contains('button', /^(Approve|Одобрить|Подтвердить)$/).click()
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('approve_tool'))
    cy.get('[role="dialog"]').contains('Exact confirmation context').should('not.exist')

    cy.get('[role="dialog"]').contains('[role="tab"]', /^(Conversations|Диалоги)$/).click()
    cy.get('[role="dialog"]').contains('button', prompt).click()
    cy.get(composer).should('contain.text', prompt)
    cy.get(composer).find('[data-type="userMention"]').should('have.attr', 'data-id', bot)
    cy.get('@send.all').should('have.length', 0)

    cy.get(chatButton).click()
    cy.get('[role="dialog"]').contains('[role="tab"]', /^(Voice call|Голосовой вызов)$/).click()
    cy.get('[role="dialog"]').contains('button', /^(Start voice call|Начать голосовой вызов)$/).click()
    cy.wait('@voiceModule')
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('start_voice'))
    cy.get('[role="dialog"]').contains('Authenticated call caption').should('be.visible')
    cy.get('[role="dialog"]').contains('button', /^(Mute microphone|Выключить микрофон)$/).click()
    cy.get('[role="dialog"]').contains('button', /^(Unmute microphone|Включить микрофон)$/).should('be.visible')
    cy.get('[role="dialog"]').contains('button', /^(End call|Завершить вызов)$/).click()
    cy.wait('@action').then((interception) => expect(requestBody(interception).operation).to.eq('end_voice'))
    cy.window().its('ravenTestVoiceDisposed').should('eq', true)
  })
})
