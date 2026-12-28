import React, { memo, forwardRef, useState } from "react";
import { Warning, CaretDown } from "@phosphor-icons/react";
import renderMarkdown from "@/utils/chat/markdown";
import DOMPurify from "@/utils/chat/purify";
import { embedderSettings } from "@/main";
import { v4 } from "uuid";
import { formatDate } from "@/utils/date";
import { useTranslation } from "react-i18next";
import { splitLeadMarker, PERSONA_OPEN_EVENT } from "@/utils/leadForm";
import LeadForm from "../LeadForm";
import Rating from "@/components/Rating";
import { canRate } from "@/utils/rating";

const ThoughtBubble = ({ thought }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  if (!thought || !embedderSettings.settings.showThoughts) return null;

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
            {thought.trim()}
          </div>
        </div>
      )}
    </div>
  );
};

const HistoricalMessage = forwardRef(
  (
    {
      uuid = v4(),
      message,
      role,
      sources = [],
      error = false,
      errorMsg = null,
      sentAt,
      allowLeadForm = true,
      ratingId = null,
      rating = null,
      unanswered = false,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const textSize = !!embedderSettings.settings.textSize
      ? `allm-text-[${embedderSettings.settings.textSize}px]`
      : "allm-text-sm";
    if (error) console.error(`ANYTHING_LLM_CHAT_WIDGET_ERROR: ${error}`);

    // Extract content between think tags if they exist
    const thinkMatches = message?.match(/<think>([\s\S]*?)<\/think>/g) || [];
    const thoughts = thinkMatches.map((match) =>
      match.replace(/<think>|<\/think>/g, "").trim(),
    );

    // Get the response content without the think tags
    const { text: responseContent, hasForm } = splitLeadMarker(
      message?.replace(/<think>[\s\S]*?<\/think>/g, "").trim() || "",
    );
    const showLeadForm =
      role === "assistant" && !error && hasForm && allowLeadForm;

    return (
      <div className="allm-py-[5px]">
        <div
          key={uuid}
          ref={ref}
          className={`allm-flex allm-items-start allm-w-full allm-h-fit ${
            role === "user" ? "allm-justify-end" : "allm-justify-start"
          }`}
        >
          <div
            style={{ wordBreak: "break-word" }}
            className={`allm-py-[11px] allm-px-4 allm-flex allm-flex-col allm-font-sans ${
              error
                ? "allm-bg-lex-danger allm-rounded-[20px] allm-rounded-tl-[6px] allm-mr-[48px] allm-ml-[12px]"
                : role === "user"
                  ? `${embedderSettings.USER_STYLES.base} allm-anything-llm-user-message`
                  : `${embedderSettings.ASSISTANT_STYLES.base} allm-anything-llm-assistant-message`
            }`}
          >
            <div className="allm-flex allm-flex-col">
              {error ? (
                <div className="allm-p-2 allm-rounded-lg allm-bg-lex-danger-soft allm-text-lex-danger-ink">
                  <span className="allm-inline-block">
                    <Warning className="allm-h-4 allm-w-4 allm-mb-1 allm-inline-block" />{" "}
                    {t("chat.could-not-respond")}
                  </span>
                  <p className="allm-text-xs allm-font-mono allm-mt-2 allm-border-l-2 allm-border-lex-danger-ink allm-pl-2 allm-bg-lex-danger allm-p-2 allm-rounded-sm">
                    {errorMsg || t("chat.server-error")}
                  </p>
                </div>
              ) : (
                <>
                  {role === "assistant" && thoughts.length > 0 && (
                    <ThoughtBubble thought={thoughts.join("\n\n")} />
                  )}
                  <span
                    className={`allm-whitespace-pre-line allm-flex allm-flex-col allm-gap-y-1 ${textSize} allm-leading-[20px]`}
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(
                        renderMarkdown(responseContent),
                      ),
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </div>

        {canRate({
          role,
          error,
          ratingId,
          noRating: embedderSettings.settings.noRating,
        }) && <Rating ratingId={ratingId} initial={rating} />}

        {role === "assistant" && !error && unanswered && (
          <div className="allm-ml-[12px] allm-mt-1">
            <button
              type="button"
              data-persona-offer=""
              onClick={() =>
                window.dispatchEvent(new CustomEvent(PERSONA_OPEN_EVENT))
              }
              className="allm-cursor-pointer allm-font-sans allm-px-3 allm-py-1 allm-min-h-[32px] allm-rounded-full allm-bg-transparent allm-border allm-border-solid allm-border-lex-accent allm-text-lex-accent allm-text-[12.5px] allm-font-semibold hover:allm-bg-lex-button hover:allm-text-lex-button-ink"
            >
              {t("chat.talk-to-person")}
            </button>
          </div>
        )}

        {showLeadForm && <LeadForm />}

        {sentAt && (
          <div
            className={`allm-font-sans allm-text-[10px] allm-text-lex-ink-faint allm-mx-[16px] allm-mt-1 ${role === "user" ? "allm-text-right" : "allm-text-left"}`}
          >
            {formatDate(sentAt)}
          </div>
        )}
      </div>
    );
  },
);

export default memo(HistoricalMessage);
