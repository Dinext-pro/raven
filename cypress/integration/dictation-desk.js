import { useConversationFixture } from '../support/conversation-extension-fixture'
import { registerDictationTests } from '../support/conversation-dictation'

describe('Raven dictation on Desk', { testIsolation: false }, () => {
  registerDictationTests(useConversationFixture('desk-dictation'), [{ surface: 'Desk', failure: 'timeout' }])
})
