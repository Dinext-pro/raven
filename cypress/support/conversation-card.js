import { extensions, openDeskWidget, requestBody } from './conversation-extension-fixture'

export function registerCardTests(fixture, surfaces) {
  const { call, testUser } = fixture
  for (const surface of surfaces) {
    it(`${surface} sends confirm and decline with the original message and action IDs`, () => {
      const isDesk = surface === 'Desk'
      const channel = fixture.channel
      const scope = isDesk ? '.raven-chat ' : ''
      if (!isDesk) cy.viewport(390, 844)
      const phase = (step) => cy.task('ravenUiPhase', surface + ' card: ' + step)

      phase('insert message')
      cy.then(() => call('frappe.client.insert', {
        doc: {
          doctype: 'Raven Message', channel_id: channel.name, message_type: 'Text',
          text: '<p>Raven card test message</p>', is_bot_message: 1, bot: testUser,
        },
      })).then(({ name: messageID }) => {
        const actions = [
          { id: 'fixture-apply', label: 'Fixture approval', status: 'Pending', can_decide: true },
          { id: 'fixture-decline', label: 'Fixture decline', status: 'Pending', can_decide: true },
        ]
        cy.intercept('POST', extensions + 'get_message_card', (req) => {
          const { message_id } = requestBody({ request: req })
          if (message_id !== messageID) return req.reply({ body: { message: null } })
          req.alias = 'card'
          req.reply({ body: { message: { text: 'Synthetic card details', protected: true, actions } } })
        })
        cy.intercept('POST', extensions + 'decide_message_action', (req) => {
          const { action_id, decision } = requestBody({ request: req })
          const action = actions.find(({ id }) => id === action_id)
          if (!action) return req.reply({ statusCode: 400 })
          action.can_decide = false
          action.status = decision === 'confirm' ? 'Applied' : 'Declined'
          req.reply({ body: { message: { status: action.status } } })
        }).as('decision')

        phase('open conversation')
        cy.visit(isDesk ? '/app/dinext' : channel.route, isDesk ? { timeout: 120000 } : {})
        if (isDesk) openDeskWidget(channel)
        phase('conversation open')
        cy.wait('@card').then((interception) => {
          expect(requestBody(interception).message_id).to.eq(messageID)
        })
        const card = scope + '[data-testid="raven-message-card"]'
        cy.get(card).should('contain.text', 'Synthetic card details')
        phase('card visible')

        for (const [action, decision] of [[actions[0], 'confirm'], [actions[1], 'reject']]) {
          cy.contains(card + ' strong', action.label).parent()
            .find(`[data-testid="raven-action-${decision}"]`).should('be.visible').click()
          cy.wait('@decision').then((interception) => {
            expect(requestBody(interception)).to.include({
              message_id: messageID, action_id: action.id, decision,
            })
          })
          cy.contains(card + ' strong', action.label).parent()
            .find(`[data-testid="raven-action-${decision}"]`).should('not.exist')
        }
      })
    })
  }
}
