import { fetchEventSource } from "@microsoft/fetch-event-source";
import { v4 } from "uuid";
import {
  antibotOn,
  getToken,
  HONEYPOT_FIELD,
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
        setAntibot(res.antibot, embedSettings);
        Object.defineProperty(messages, "flowMode", {
          value: res.flowMode ?? "ai",
        });
        // Booking page of the widget, when the company set one (#162).
        Object.defineProperty(messages, "booking", {
          value: res.booking ?? null,
        });
        // «Hablar con una persona», only when the company turned it on (#162).
        Object.defineProperty(messages, "persona", {
          value: res.persona ?? null,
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
    // Every contact carries a fresh token; a refused check is retried once
    // with another one, keeping what the visitor typed.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(`${baseApiUrl}/${embedId}/lead`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          ...lead,
          ...(honeypot.value ? { [HONEYPOT_FIELD]: honeypot.value } : {}),
          ...(antibotOn()
            ? { antibotToken: await getToken("lead", sessionId) }
            : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 403 && body.antibot && attempt === 0) continue;
      if (!res.ok) throw new Error(body.error || "No se pudo enviar.");
      honeypot.value = "";
      return body;
    }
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
  streamChat: async function (
    sessionId,
    embedSettings,
    message,
    handleChat,
    retried = false,
  ) {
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
        : { antibotToken: await getToken("chat", sessionId) };
    let retry = false;
    try {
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
            if (response.status === 403) {
              writeProof(embedId, sessionId, null);
              // Expired or refused proof: one more try with a fresh token, same text.
              if (antibotOn() && !retried) {
                const refused = await response
                  .clone()
                  .json()
                  .catch(() => null);
                if (refused?.antibot) {
                  retry = true;
                  ctrl.abort();
                  throw new Error("antibot-retry");
                }
              }
            }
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
          if (retry) throw err;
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
    } catch (error) {
      if (!retry) throw error;
    }
    if (retry)
      return ChatService.streamChat(
        sessionId,
        embedSettings,
        message,
        handleChat,
        true,
      );
  },
};

export default ChatService;
