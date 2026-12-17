import { fetchEventSource } from "@microsoft/fetch-event-source";
import { v4 } from "uuid";
import {
  antibotOn,
  getToken,
  honeypot,
  readProof,
  setAntibot,
  writeProof,
} from "@/utils/antibot";

const ChatService = {
  embedSessionHistory: async function (embedSettings, sessionId) {
    const { embedId, baseApiUrl } = embedSettings;
    return await fetch(`${baseApiUrl}/${embedId}/${sessionId}`)
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Invalid response from server");
      })
      .then((res) => {
        const messages = res.history.map((msg) => ({
          ...msg,
          id: v4(),
          sender: msg.role === "user" ? "user" : "system",
          textResponse: msg.content,
          close: false,
        }));
        // The history reply says whether this embed has a guided conversation,
        // so an AI-only chat never waits for (or asks for) the flow.
        setAntibot(res.antibot);
        Object.defineProperty(messages, "flowMode", {
          value: res.flowMode ?? "ai",
        });
        return messages;
      })
      .catch((e) => {
        console.error(e);
        return [];
      });
  },
  resetEmbedChatSession: async function (embedSettings, sessionId) {
    const { baseApiUrl, embedId } = embedSettings;
    return await fetch(`${baseApiUrl}/${embedId}/${sessionId}`, {
      method: "DELETE",
    })
      .then((res) => res.ok)
      .catch(() => false);
  },
  submitLead: async function (embedSettings, sessionId, lead) {
    const { baseApiUrl, embedId } = embedSettings;
    const res = await fetch(`${baseApiUrl}/${embedId}/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        ...lead,
        ...(honeypot.value ? { website: honeypot.value } : {}),
        ...(antibotOn() ? { antibotToken: await getToken("lead") } : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "No se pudo enviar.");
    honeypot.value = "";
    return body;
  },
  // Guided conversation (#161): the published flow, which the widget then runs
  // on its own. Any failure means "no flow": the chat works as it always did.
  fetchFlow: async function (embedSettings) {
    const { embedId, baseApiUrl } = embedSettings;
    try {
      const res = await fetch(`${baseApiUrl}/${embedId}/flow`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return { mode: "ai" };
      const body = await res.json();
      if (!["flow", "hybrid"].includes(body?.mode) || !body.flow?.steps?.length)
        return { mode: "ai" };
      return body;
    } catch {
      return { mode: "ai" };
    }
  },
  streamChat: async function (sessionId, embedSettings, message, handleChat) {
    const { baseApiUrl, embedId, username } = embedSettings;
    const overrides = {
      prompt: embedSettings?.prompt ?? null,
      model: embedSettings?.model ?? null,
      temperature: embedSettings?.temperature ?? null,
    };

    const ctrl = new AbortController();
    // First message of the session: a fresh token; afterwards the signed
    // proof the server handed back.
    const proof = antibotOn() ? readProof(embedId, sessionId) : null;
    const antibot = !antibotOn()
      ? {}
      : proof
        ? { antibotSession: proof }
        : { antibotToken: await getToken("chat") };
    await fetchEventSource(`${baseApiUrl}/${embedId}/stream-chat`, {
      method: "POST",
      body: JSON.stringify({
        message,
        sessionId,
        username,
        ...overrides,
        ...antibot,
      }),
      signal: ctrl.signal,
      openWhenHidden: true,
      async onopen(response) {
        if (response.ok) {
          const issued = response.headers.get("X-Antibot-Session");
          if (issued) writeProof(embedId, sessionId, issued);
          return; // everything's good
        } else if (response.status >= 400) {
          // A refused check must not keep a stale proof: the next try asks again.
          if (response.status === 403) writeProof(embedId, sessionId, null);
          await response
            .json()
            .then((serverResponse) => {
              handleChat(serverResponse);
            })
            .catch(() => {
              handleChat({
                id: v4(),
                type: "abort",
                textResponse: null,
                sources: [],
                close: true,
                error: `An error occurred while streaming response. Code ${response.status}`,
              });
            });
          ctrl.abort();
          throw new Error();
        } else {
          handleChat({
            id: v4(),
            type: "abort",
            textResponse: null,
            sources: [],
            close: true,
            error: `An error occurred while streaming response. Unknown Error.`,
          });
          ctrl.abort();
          throw new Error("Unknown Error");
        }
      },
      async onmessage(msg) {
        try {
          const chatResult = JSON.parse(msg.data);
          handleChat(chatResult);
        } catch {}
      },
      onerror(err) {
        handleChat({
          id: v4(),
          type: "abort",
          textResponse: null,
          sources: [],
          close: true,
          error: `An error occurred while streaming response. ${err.message}`,
        });
        ctrl.abort();
        throw new Error();
      },
    });
  },
};

export default ChatService;
