import { useConversationFixture } from '../support/conversation-extension-fixture'
import { registerCardTests } from '../support/conversation-card'

describe('Raven card on mobile web', { testIsolation: false }, () => {
  registerCardTests(useConversationFixture('mobile-card'), ['mobile web'])
})
