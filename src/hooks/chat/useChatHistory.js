import ChatService from "@/models/chatService";
import { useEffect, useState } from "react";

export default function useChatHistory(settings = null, sessionId = null) {
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [flowMode, setFlowMode] = useState(null);
  const [booking, setBooking] = useState(null);
  const [persona, setPersona] = useState(null);

  useEffect(() => {
    async function fetchChatHistory() {
      if (!sessionId || !settings) return;
      try {
        const formattedMessages = await ChatService.embedSessionHistory(
          settings,
          sessionId,
        );
        setFlowMode(formattedMessages.flowMode ?? "ai");
        setBooking(formattedMessages.booking ?? null);
        setPersona(formattedMessages.persona ?? null);
        setMessages(formattedMessages);
        setLoading(false);
      } catch (error) {
        console.error("Error fetching historical chats:", error);
        setFlowMode("ai");
        setLoading(false);
      }
    }
    fetchChatHistory();
  }, [sessionId, settings]);

  return {
    chatHistory: messages,
    setChatHistory: setMessages,
    loading,
    flowMode,
    booking,
    persona,
  };
}
