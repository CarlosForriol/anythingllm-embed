import { useRef } from "react";
import ChatWindowHeader from "./Header";
import SessionId from "../SessionId";
import useChatHistory from "@/hooks/chat/useChatHistory";
import ChatContainer from "./ChatContainer";
import Sponsor from "../Sponsor";
import { ChatHistoryLoading } from "./ChatContainer/ChatHistory";
import ResetChat from "../ResetChat";
import AiNotice from "../AiNotice";
import useFlow from "@/hooks/useFlow";
import BookingButton from "../BookingButton";
import PersonaButton from "../PersonaButton";
import { stepById } from "@/flow/runtime";
import { registerSlot } from "@/utils/antibot";
import { useTranslation } from "react-i18next";

export default function ChatWindow({ closeChat, settings, sessionId }) {
  const { t } = useTranslation();
  const { chatHistory, setChatHistory, loading, flowMode, booking, persona } =
    useChatHistory(settings, sessionId);

  // Guided conversation (#161); "ai" mode leaves the chat exactly as it was.
  const aiCountRef = useRef(0);
  const flow = useFlow(settings, sessionId, aiCountRef, flowMode);
  // The AI notice only appears where an AI can answer.
  const showAiNotice = !flow.loading && flow.mode !== "flow";
  // A guided conversation that ends offering the booking shows its own button.
  const endOffersBooking = Boolean(
    flow.run?.done && flow.flow && stepById(flow.flow, flow.run.endId)?.booking,
  );

  if (loading || flow.loading) {
    return (
      <div className="allm-flex allm-flex-col allm-h-full">
        <ChatWindowHeader
          sessionId={sessionId}
          settings={settings}
          iconUrl={settings.brandImageUrl}
          closeChat={closeChat}
          setChatHistory={setChatHistory}
        />
        {showAiNotice && <AiNotice settings={settings} />}
        <ChatHistoryLoading />
        <div className="allm-pt-4 allm-pb-2 allm-h-fit allm-gap-y-1">
          <SessionId />
          <Sponsor settings={settings} />
        </div>
      </div>
    );
  }

  setEventDelegatorForCodeSnippets();

  return (
    <div className="allm-flex allm-flex-col allm-h-full allm-relative">
      {/* Where the Turnstile check shows if Cloudflare needs the person. */}
      <div
        ref={(el) => registerSlot(el, t("chat.antibot-title"))}
        style={{ display: "none" }}
      />
      {!settings.noHeader && (
        <ChatWindowHeader
          sessionId={sessionId}
          settings={settings}
          iconUrl={settings.brandImageUrl}
          closeChat={closeChat}
          setChatHistory={setChatHistory}
        />
      )}
      {showAiNotice && <AiNotice settings={settings} />}
      <div className="allm-flex-grow allm-overflow-y-auto allm-bg-lex-body">
        <ChatContainer
          sessionId={sessionId}
          settings={settings}
          knownHistory={chatHistory}
          flow={flow}
          aiCountRef={aiCountRef}
          booking={booking}
          persona={persona}
        />
      </div>
      <div className="allm-pt-1 allm-pb-3 allm-h-fit allm-flex allm-flex-col allm-gap-y-1 allm-z-10 allm-bg-lex-window">
        {((booking && !endOffersBooking) || persona) && (
          <div className="allm-flex allm-flex-wrap allm-justify-center allm-gap-2 allm-pb-1 allm-px-3">
            {booking && !endOffersBooking && (
              <BookingButton
                booking={booking}
                settings={settings}
                sessionId={sessionId}
              />
            )}
            {persona && <PersonaButton />}
          </div>
        )}
        <Sponsor settings={settings} />
        <ResetChat
          setChatHistory={setChatHistory}
          settings={settings}
          sessionId={sessionId}
          closeChat={closeChat}
        />
      </div>
    </div>
  );
}

// Enables us to safely markdown and sanitize all responses without risk of injection
// but still be able to attach a handler to copy code snippets on all elements
// that are code snippets.
function copyCodeSnippet(uuid) {
  const target = document.querySelector(`[data-code="${uuid}"]`);
  if (!target) return false;

  const markdown =
    target.parentElement?.parentElement?.querySelector(
      "pre:first-of-type",
    )?.innerText;
  if (!markdown) return false;

  window.navigator.clipboard.writeText(markdown);

  target.classList.add("allm-text-lex-success");
  const originalText = target.innerHTML;
  target.innerText = "Copied!";
  target.setAttribute("disabled", true);

  setTimeout(() => {
    target.classList.remove("allm-text-lex-success");
    target.innerHTML = originalText;
    target.removeAttribute("disabled");
  }, 2500);
}

// Listens and hunts for all data-code-snippet clicks.
function setEventDelegatorForCodeSnippets() {
  document?.addEventListener("click", function (e) {
    const target = e.target.closest("[data-code-snippet]");
    const uuidCode = target?.dataset?.code;
    if (!uuidCode) return false;
    copyCodeSnippet(uuidCode);
  });
}
