import { XCircleIcon } from "lucide-react"
import type { Message } from "@raven/types/common/Message"
import { Button } from "@components/ui/button"
import { cn } from "@lib/utils"
import _ from "@lib/translate"
import { RepliedMessagePreview } from "@components/features/message/renderers/RepliedMessagePreview"
import { useIsMobile } from "@hooks/use-mobile"
import { getReplyDetails } from "./replyContext"

/**
 * Shown at the top of the composer while replying — the shared replied-message
 * preview plus a ✕ to cancel. The composer threads the target through the send as
 * linked_message; this is purely the contextual header.
 */
export const ReplyPreviewBanner = ({
    message,
    onCancel,
    showFormatting,
}: {
    message: Message
    onCancel: () => void
    showFormatting: boolean
}) => {

    const isMobile = useIsMobile()
    return (
        <div className={cn("flex items-center gap-2 bg-surface-gray-1 md:px-3 md:py-2.5", showFormatting && "m-2 rounded")}>
            <div className="min-w-0 flex-1 md:border-l-2 border-l-4 md:py-0 py-2 md:border-outline-gray-3 border-outline-gray-4 pl-2">
                <RepliedMessagePreview details={getReplyDetails(message)} />
            </div>
            <Button type="button" variant="ghost" size={isMobile ? "lg" : "md"}
                className="active:bg-transparent"
                isIconButton aria-label={_("Cancel reply")} onClick={onCancel}>
                <XCircleIcon />
            </Button>
        </div>
    )
}
