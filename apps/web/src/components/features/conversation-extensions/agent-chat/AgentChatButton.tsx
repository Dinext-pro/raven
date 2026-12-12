import { useState } from "react"
import { BotMessageSquare } from "lucide-react"
import { useSetAtom } from "jotai"
import { toast } from "sonner"
import { Button } from "@components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/ui/tabs"
import { focusComposer, insertComposerContent } from "@components/features/ChatInput/composerFocus"
import { ResponsiveDialog, ResponsiveDialogHeader } from "@components/features/message/actions/dialogs/ResponsiveDialog"
import { makeMessageTarget, messageTargetAtom } from "@utils/channelAtoms"
import _ from "@lib/translate"
import { AgentConversationManager } from "./AgentConversationManager"
import { AgentHistory, AgentResults } from "./AgentResults"
import { AgentVoiceCall } from "./AgentVoiceCall"
import { AgentRunList } from "./AgentRunList"
import { agentPromptContent } from "./agentChat"
import { AgentSecretQuestionContext, getAgentSecretQuestionScope } from "./agentSecretQuestion"
import { useAgentChat } from "./useAgentChat"

export function AgentChatButton({ channelID }: { channelID: string }) {
    const [open, setOpen] = useState(false)
    const [pollStarted, setPollStarted] = useState(0)
    const setMessageTarget = useSetAtom(messageTargetAtom(channelID))
    const { chat, busy, perform, refresh, requestAction } = useAgentChat(channelID, open, pollStarted)
    if (!chat?.enabled) return null
    const speechConversation = open && chat.private_chat && chat.agent.tts_enabled ? chat.active ?? undefined : undefined

    const refreshStatus = () => {
        setPollStarted(Date.now())
        refresh()
    }

    const insertDraft = (prompt: string) => {
        const address = chat.private_chat ? undefined : { id: chat.agent.bot_user, label: chat.agent.title }
        if (!insertComposerContent(channelID, agentPromptContent(prompt, address))) {
            toast.error(_("The message composer is unavailable."))
            return
        }
        setOpen(false)
        requestAnimationFrame(() => focusComposer(channelID))
    }

    const showRequest = (messageID: string) => {
        setOpen(false)
        setMessageTarget(makeMessageTarget(messageID))
    }

    return (
        <>
            <Button type="button" variant="ghost" size="sm" isIconButton aria-label={_("Agent chat")} title={_("Agent chat")}
                data-testid="raven-agent-chat" onClick={() => { setOpen(true); refreshStatus() }}>
                <BotMessageSquare />
            </Button>
            <ResponsiveDialog open={open} onClose={() => setOpen(false)}>
                <ResponsiveDialogHeader title={chat.agent.title} description={_("Agent chat")} />
                <Tabs defaultValue="conversations" className="min-h-0">
                    <TabsList>
                        <TabsTrigger value="conversations">{_("Conversations")}</TabsTrigger>
                        <TabsTrigger value="runs">{_("Runs")}</TabsTrigger>
                        <TabsTrigger value="results">{_("Results")}</TabsTrigger>
                        {chat.agent.voice_enabled && <TabsTrigger value="voice">{_("Voice call")}</TabsTrigger>}
                    </TabsList>
                    <TabsContent value="conversations" className="max-h-[60dvh] space-y-3 overflow-y-auto pe-1">
                        <AgentConversationManager key={chat.active ?? "none"} chat={chat} busy={!!busy} perform={perform} />
                        {!!chat.agent.starter_prompts?.length && (
                            <div className="space-y-1">
                                <h3 className="text-sm font-medium">{_("Insert a starter prompt")}</h3>
                                <div className="flex flex-wrap gap-1">
                                    {chat.agent.starter_prompts.map((prompt, index) => (
                                        <Button key={index} variant="outline" size="sm" className="h-auto max-w-full whitespace-normal text-start"
                                            onClick={() => insertDraft(prompt)}>{prompt}</Button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <AgentSecretQuestionContext.Provider value={getAgentSecretQuestionScope(channelID, chat, open)}>
                            <AgentHistory key={JSON.stringify([channelID, chat.active])} rows={chat.history ?? []}
                                busy={!!busy} perform={perform} onAnswer={insertDraft} speechConversation={speechConversation} />
                        </AgentSecretQuestionContext.Provider>
                    </TabsContent>
                    <TabsContent value="runs" className="max-h-[60dvh] overflow-y-auto pe-1">
                        <AgentRunList events={chat.events ?? []} busy={!!busy} perform={perform} refresh={refreshStatus} showRequest={showRequest} />
                    </TabsContent>
                    <TabsContent value="results" className="max-h-[60dvh] overflow-y-auto pe-1">
                        <AgentResults key={chat.active ?? "none"} artifacts={chat.artifacts ?? []}
                            confirmations={chat.confirmations ?? []} busy={!!busy} perform={perform} />
                    </TabsContent>
                    {chat.agent.voice_enabled && (
                        <TabsContent value="voice">
                            <AgentVoiceCall key={chat.agent.name + (chat.active ?? "")} agentName={chat.agent.name}
                                conversationId={chat.active ?? undefined} requestAction={requestAction} />
                        </TabsContent>
                    )}
                </Tabs>
            </ResponsiveDialog>
        </>
    )
}
