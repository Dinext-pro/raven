import React, { useEffect } from 'react'
import ChatInput from './ChatInput/ChatInput'
import MessageStream from './MessageStream/MessageStream'
import { useDeskVoiceTranscriptionEnabled } from './conversationExtensions'

const ChatView = ({ selectedChannel }) => {

    /**
     * We need to hide the chat interface after a delay if the selected channel is empty
     */
    const [show, setShow] = React.useState(selectedChannel ? true : false)
    const [drafts, setDrafts] = React.useState({})
    const canTranscribe = useDeskVoiceTranscriptionEnabled(selectedChannel)

    useEffect(() => {
        if (!selectedChannel) {
            setTimeout(() => {
                setShow(false)
            }, 300)
        } else {
            setShow(true)
        }
    }, [selectedChannel])


    return (
        <div className={`raven-chat-view`}>
            {show &&
                <div className='raven-chat-view-container'>
                    <MessageStream channelID={selectedChannel} canTranscribe={canTranscribe} />
                    {selectedChannel && <ChatInput key={selectedChannel} channelID={selectedChannel} canTranscribe={canTranscribe}
                        text={drafts[selectedChannel] ?? ''}
                        setText={(update) => setDrafts((current) => ({
                            ...current,
                            [selectedChannel]: update(current[selectedChannel] ?? ''),
                        }))} />}
                </div>
            }
        </div>
    )
}

export default ChatView