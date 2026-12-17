import { forwardRef, memo, useState } from "react";
import { Warning, CircleNotch, CaretDown } from "@phosphor-icons/react";
import renderMarkdown from "@/utils/chat/markdown";
import { splitLeadMarker } from "@/utils/leadForm";
import { embedderSettings } from "@/main";
import { formatDate } from "@/utils/date";
import { useTranslation } from "react-i18next";

const ThinkingIndicator = ({ hasThought }) => {
  if (hasThought) {
    return (
      <div className="allm-flex allm-items-center allm-gap-x-2 allm-text-lex-ink-muted">
        <CircleNotch size={16} className="allm-animate-spin" />
        <span className="allm-text-sm">Thinking...</span>
      </div>
    );
  }
  return <div className="allm-mx-4 allm-my-1 allm-dot-falling"></div>;
};

const ThoughtBubble = ({ thought }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  if (!thought || !embedderSettings.settings.showThoughts) return null;

  const cleanThought = thought.replace(/<\/?think>/g, "").trim();

  return (
    <div className="allm-mb-2">
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="allm-cursor-pointer allm-flex allm-items-center allm-gap-x-1.5 allm-text-lex-ink-faint hover:allm-text-lex-ink-muted"
      >
        <CaretDown
          size={14}
          weight="bold"
          className={`allm-transition-transform ${isExpanded ? "allm-rotate-180" : ""}`}
        />
        <span className="allm-text-xs allm-font-medium">View thoughts</span>
      </div>
      {isExpanded && (
        <div className="allm-mt-2 allm-mb-3 allm-pl-0 allm-border-l-2 allm-border-lex-line">
          <div className="allm-text-xs allm-text-lex-ink-muted allm-font-mono allm-whitespace-pre-wrap">
            {cleanThought}
          </div>
        </div>
      )}
    </div>
  );
};

const PromptReply = forwardRef(
  ({ uuid, reply, pending, error, sources = [], sentAt }, ref) => {
    const { t } = useTranslation();
    if (!reply && sources.length === 0 && !pending && !error) return null;
    if (error) console.error(`ANYTHING_LLM_CHAT_WIDGET_ERROR: ${error}`);

    // Extract content between think tags if they exist
    const thinkMatches = reply?.match(/<think>([\s\S]*?)<\/think>/g) || [];
    const thoughts = thinkMatches.map((match) =>
      match.replace(/<\/?think>/g, "").trim()
    );

    const hasIncompleteThinkTag =
      reply?.includes("<think>") && !reply?.includes("</think>");

    // For incomplete think tags during streaming, extract the content after the opening tag
    const streamingThought = hasIncompleteThinkTag
      ? reply
          ?.split("<think>")
          .pop()
          ?.replace(/<\/?think>/g, "")
          .trim()
      : null;

    const lastThought = streamingThought || thoughts[thoughts.length - 1];
    const isThinking = hasIncompleteThinkTag || pending;

    // Get the response content without the think tags - clean more aggressively
    const responseContent = reply
      ?.replace(/<think>[\s\S]*?<\/think>/g, "") // Remove complete think blocks
      .replace(/<think>.*$/g, "") // Remove any incomplete think blocks at the end
      .replace(/<\/?think>/g, "") // Remove any stray think tags
      .trim();
    // The lead-form marker (#67) is rendered as a form once the reply is final.
    const visibleContent = splitLeadMarker(responseContent || "").text;

    if (isThinking) {
      return (
        <div className="allm-py-[5px]">
          <div className="allm-flex allm-items-start allm-w-full allm-h-fit allm-justify-start">
            <div
              style={{
                wordBreak: "break-word",
              }}
              className={`allm-py-[11px] allm-px-4 allm-flex allm-flex-col ${embedderSettings.ASSISTANT_STYLES.base}`}
            >
              {hasIncompleteThinkTag && streamingThought && (
                <ThoughtBubble thought={streamingThought} />
              )}
              <ThinkingIndicator hasThought={hasIncompleteThinkTag} />
            </div>
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="allm-py-[5px]">
          <div className="allm-flex allm-items-start allm-w-full allm-h-fit allm-justify-start">
            <div className="allm-py-[11px] allm-px-4 allm-rounded-[20px] allm-rounded-tl-[6px] allm-flex allm-flex-col allm-bg-lex-danger allm-mr-[48px] allm-ml-[12px]">
              <div className="allm-flex allm-gap-x-5">
                <span className="allm-inline-block allm-p-2 allm-rounded-lg allm-bg-lex-danger-soft allm-text-lex-danger-ink">
                  <Warning className="allm-h-4 allm-w-4 allm-mb-1 allm-inline-block" />{" "}
                  {t("chat.could-not-respond")}
                  <span className="allm-text-xs">{t("chat.server-error")}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="allm-py-[5px]">
        <div
          key={uuid}
          ref={ref}
          className="allm-flex allm-items-start allm-w-full allm-h-fit allm-justify-start"
        >
          <div
            style={{
              wordBreak: "break-word",
            }}
            className={`allm-py-[11px] allm-px-4 allm-flex allm-flex-col ${embedderSettings.ASSISTANT_STYLES.base}`}
          >
            {thoughts.length > 0 && (
              <ThoughtBubble thought={thoughts.join("\n\n")} />
            )}
            <div className="allm-flex allm-gap-x-5">
              <span
                className="allm-font-sans allm-reply allm-whitespace-pre-line allm-font-normal allm-text-sm allm-md:text-sm allm-flex allm-flex-col allm-gap-y-1"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(visibleContent),
                }}
              />
            </div>
          </div>
        </div>
        {sentAt && (
          <div className="allm-text-[10px] allm-text-lex-ink-faint allm-mx-[16px] allm-mt-1 allm-text-left allm-font-sans">
            {formatDate(sentAt)}
          </div>
        )}
      </div>
    );
  }
);

export default memo(PromptReply);
