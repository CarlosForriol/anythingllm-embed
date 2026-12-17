// Cloudflare Turnstile (#158). Everything here is inert unless the server's
// history reply carries a site key. The challenge runs in an iframe served by
// OUR instance (GET /embed/:embedId/antibot), never on the client's page: only
// our hostname is registered in Turnstile and the client's CSP needs just
// frame-src to our origin. The iframe is off-screen until Cloudflare needs the
// person, then it shows inside the chat window. The honeypot works without any
// of it.
const TIMEOUT_MS = 20000;
const INTERACTIVE_TIMEOUT_MS = 120000;
const MARGIN_MS = 60000;

const state = { siteKey: null, settings: null, slot: null, title: "" };

// Neutral name no autofill heuristic knows; the server reads the same one.
export const HONEYPOT_FIELD = "lx_tr9";
// Hidden field real people never fill in (see LeadForm and FlowStep).
export const honeypot = { value: "" };
export const OFFSCREEN = {
  position: "absolute",
  left: "-9999px",
  width: "1px",
  height: "1px",
  opacity: 0,
};
// Keeps browsers and password managers from filling the trap.
export const HONEYPOT_ATTRS = {
  type: "text",
  name: HONEYPOT_FIELD,
  tabIndex: -1,
  autoComplete: "off",
  "aria-hidden": "true",
  "data-lpignore": "true",
  "data-1p-ignore": "true",
  "data-bwignore": "true",
  "data-form-type": "other",
};

export function setAntibot(config, settings) {
  state.siteKey = config?.siteKey || null;
  state.settings = settings || null;
}

export const antibotOn = () => Boolean(state.siteKey);

/** The chat window hands over the element the challenge shows in. */
export function registerSlot(el, title) {
  state.slot = el || null;
  state.title = title || "";
}

const SLOT_STYLE =
  "position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(255,255,255,.9)";

function randomNonce() {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

/** A fresh single-use token bound to this session, or null. */
export function getToken(action, sessionId) {
  const { settings } = state;
  if (!state.siteKey || !settings) return Promise.resolve(null);
  return new Promise((resolve) => {
    const nonce = randomNonce();
    const base = new URL(
      `${settings.baseApiUrl}/${settings.embedId}/antibot`,
      window.location.href,
    );
    const ours = base.origin;
    base.search = new URLSearchParams({
      action,
      session: sessionId,
      nonce,
      origin: window.location.origin,
    }).toString();

    const frame = document.createElement("iframe");
    frame.title = state.title || "Security check";
    frame.src = base.toString();
    const hiddenStyle =
      "position:absolute;left:-9999px;width:1px;height:1px;border:0";
    frame.style.cssText = hiddenStyle;
    const slot = state.slot;
    (slot || document.body).appendChild(frame);

    let timer;
    const finish = (token) => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      document.removeEventListener("keydown", onKey, true);
      frame.remove();
      if (slot) {
        slot.style.display = "none";
        slot.removeAttribute("role");
        slot.removeAttribute("aria-label");
      }
      resolve(token || null);
    };
    const arm = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(null), ms);
    };
    const onKey = (event) => {
      if (event.key === "Escape") finish(null);
    };
    const onMessage = (event) => {
      // Our origin, our iframe, this request's nonce: nothing else counts.
      if (event.origin !== ours || event.source !== frame.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "lexppia-antibot" || data.nonce !== nonce)
        return;
      if (data.state === "token" && typeof data.token === "string")
        return finish(data.token);
      if (data.state === "error") return finish(null);
      if (data.state === "show" && slot) {
        slot.style.cssText = `${SLOT_STYLE};display:flex`;
        slot.setAttribute("role", "dialog");
        slot.setAttribute("aria-label", state.title);
        frame.style.cssText = "border:0;width:300px;height:65px";
        frame.focus();
        document.addEventListener("keydown", onKey, true);
        arm(INTERACTIVE_TIMEOUT_MS);
      }
      if (data.state === "hide" && slot) {
        slot.style.display = "none";
        frame.style.cssText = hiddenStyle;
      }
    };
    window.addEventListener("message", onMessage);
    arm(TIMEOUT_MS);
  });
}

const proofKey = (embedId, sessionId) => `allm_${embedId}_${sessionId}_ab`;

/** The stored proof, unless it is expired or about to be: then it is absent. */
export function readProof(embedId, sessionId) {
  try {
    const proof = window.sessionStorage.getItem(proofKey(embedId, sessionId));
    if (!proof) return null;
    const expires = Number(proof.split(".")[2]);
    if (!Number.isFinite(expires) || expires - MARGIN_MS <= Date.now()) {
      window.sessionStorage.removeItem(proofKey(embedId, sessionId));
      return null;
    }
    return proof;
  } catch {
    return null;
  }
}

export function writeProof(embedId, sessionId, proof) {
  try {
    if (proof)
      window.sessionStorage.setItem(proofKey(embedId, sessionId), proof);
    else window.sessionStorage.removeItem(proofKey(embedId, sessionId));
  } catch {}
}
