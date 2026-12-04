import { useConversationFixture } from '../support/conversation-extension-fixture'
import { registerCardTests } from '../support/conversation-card'

describe('Raven card on Desk', { testIsolation: false }, () => {
  registerCardTests(useConversationFixture('desk-card'), ['Desk'])
})
