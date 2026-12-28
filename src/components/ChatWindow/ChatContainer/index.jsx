import React, { useState, useEffect, useMemo, useRef } from "react";
import ChatHistory from "./ChatHistory";
import PromptInput from "./PromptInput";
import handleChat from "@/utils/chat";
import ChatService from "@/models/chatService";
import { LEAD_SUBMITTED_EVENT, PERSONA_OPEN_EVENT } from "@/utils/leadForm";
import LeadForm from "./ChatHistory/LeadForm";
import { FlowControls } from "@/components/FlowStep";
import { mergeFlow } from "@/flow/merge";
export const SEND_TEXT_EVENT = "anythingllm-embed-send-prompt";

export default function ChatContainer({
  sessionId,
  settings,
  knownHistory = [],
  flow = null,
  aiCountRef = null,
  booking = null,
  persona = null,
}) {
  const [message, setMessage] = useState("");
  const [loadingResponse, setLoadingResponse] = useState(false);
  const [chatHistory, setChatHistory] = useState(knownHistory);
  // «Hablar con una persona» (#162): the contact form, opened on request.
  const [personaOpen, setPersonaOpen] = useState(false);
  const [personaRequest, setPersonaRequest] = useState(0);
  const personaRef = useRef(null);

  // Guided conversation (#161): its messages join the chat in order, and its
  // pending question is offered under the last message.
  const flowOn = Boolean(flow && flow.mode !== "ai" && flow.run);
  if (aiCountRef) aiCountRef.current = chatHistory.length;
  const shownHistory = useMemo(
    () => (flowOn ? mergeFlow(chatHistory, flow.run.transcript) : chatHistory),
    [chatHistory, flowOn, flow?.run?.transcript],
  );

  // Resync history if the ref to known history changes
  // eg: cleared.
  useEffect(() => {
    if (knownHistory.length !== chatHistory.length)
      setChatHistory([...knownHistory]);
  }, [knownHistory]);

  const handleMessageChange = (event) => {
    setMessage(event.target.value);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!message || message === "") return false;

    const prevChatHistory = [
      ...chatHistory,
      { content: message, role: "user", sentAt: Math.floor(Date.now() / 1000) },
      {
        content: "",
        role: "assistant",
        pending: true,
        userMessage: message,
        animate: true,
        sentAt: Math.floor(Date.now() / 1000),
      },
    ];
    setChatHistory(prevChatHistory);
    setMessage("");
    setLoadingResponse(true);
  };

  const sendCommand = (command, history = [], attachments = []) => {
    if (!command || command === "") return false;

    let prevChatHistory;
    if (history.length > 0) {
      // use pre-determined history chain.
      prevChatHistory = [
        ...history,
        {
          content: "",
          role: "assistant",
          pending: true,
          userMessage: command,
          attachments,
          animate: true,
        },
      ];
    } else {
      prevChatHistory = [
        ...chatHistory,
        {
          content: command,
          role: "user",
          attachments,
        },
        {
          content: "",
          role: "assistant",
          pending: true,
          userMessage: command,
          animate: true,
        },
      ];
    }

    setChatHistory(prevChatHistory);
    setLoadingResponse(true);
  };

  useEffect(() => {
    async function fetchReply() {
      const promptMessage =
        chatHistory.length > 0 ? chatHistory[chatHistory.length - 1] : null;
      const remHistory = chatHistory.length > 0 ? chatHistory.slice(0, -1) : [];
      var _chatHistory = [...remHistory];

      if (!promptMessage || !promptMessage?.userMessage) {
        setLoadingResponse(false);
        return false;
      }

      await ChatService.streamChat(
        sessionId,
        settings,
        promptMessage.userMessage,
        (chatResult) =>
          handleChat(
            chatResult,
            setLoadingResponse,
            setChatHistory,
            remHistory,
            _chatHistory,
          ),
      );
      return;
    }

    loadingResponse === true && fetchReply();
  }, [loadingResponse, chatHistory]);

  const handleAutofillEvent = (event) => {
    if (!event.detail.command) return;
    sendCommand(event.detail.command, [], []);
  };

  // The lead form (#67) continues the conversation with what was sent and the
  // confirmation the server stored for it.
  const handleLeadSubmitted = (event) => {
    const { summary, reply } = event.detail || {};
    if (!summary || !reply) return;
    const sentAt = Math.floor(Date.now() / 1000);
    setChatHistory((prev) => [
      ...prev,
      { content: summary, role: "user", sentAt },
      { content: reply, role: "assistant", sentAt },
    ]);
  };

  useEffect(() => {
    window.addEventListener(LEAD_SUBMITTED_EVENT, handleLeadSubmitted);
    return () => {
      window.removeEventListener(LEAD_SUBMITTED_EVENT, handleLeadSubmitted);
    };
  }, []);

  // Every press of the button brings the whole form into view, also when it
  // is already open and the visitor has scrolled away from it.
  useEffect(() => {
    if (!personaRequest) return;
    personaRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [personaRequest]);

  useEffect(() => {
    if (!persona) return;
    const open = () => {
      setPersonaOpen(true);
      setPersonaRequest((n) => n + 1);
    };
    window.addEventListener(PERSONA_OPEN_EVENT, open);
    return () => window.removeEventListener(PERSONA_OPEN_EVENT, open);
  }, [persona]);

  useEffect(() => {
    window.addEventListener(SEND_TEXT_EVENT, handleAutofillEvent);
    return () => {
      window.removeEventListener(SEND_TEXT_EVENT, handleAutofillEvent);
    };
  }, []);

  return (
    <div className="allm-h-full allm-w-full allm-flex allm-flex-col">
      <div className="allm-flex-1 allm-min-h-0 allm-mb-8">
        <ChatHistory
          settings={settings}
          history={shownHistory}
          flowControls={
            flowOn || (persona && personaOpen) ? (
              <>
                {flowOn && (
                  <FlowControls
                    flow={flow}
                    settings={settings}
                    sessionId={sessionId}
                    booking={booking}
                    busy={loadingResponse}
                  />
                )}
                {persona && personaOpen && (
                  <div ref={personaRef} className="allm-scroll-mb-8">
                    <LeadForm
                      wantsPerson
                      personaText={persona.text}
                      onClose={() => setPersonaOpen(false)}
                    />
                  </div>
                )}
              </>
            ) : null
          }
        />
      </div>
      {/* No free text box in a conversation without AI. */}
      {flow?.mode !== "flow" && (
        <div className="allm-flex-shrink-0 allm-mt-auto">
          <PromptInput
            settings={settings}
            message={message}
            submit={handleSubmit}
            onChange={handleMessageChange}
            inputDisabled={loadingResponse}
            buttonDisabled={loadingResponse}
          />
        </div>
      )}
    </div>
  );
}
