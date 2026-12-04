import { useConversationFixture } from '../support/conversation-extension-fixture'
import { registerDictationTests } from '../support/conversation-dictation'

describe('Raven dictation recovery on web and mobile web', { testIsolation: false }, () => {
  registerDictationTests(useConversationFixture('web-dictation'), [
    { surface: 'desktop web', failure: 'denied' },
    { surface: 'mobile web', failure: 'unsupported' },
    { surface: 'desktop web', failure: 'timeout' },
    { surface: 'mobile web', failure: 'provider' },
    { surface: 'mobile web', failure: 'silence' },
  ])
})
