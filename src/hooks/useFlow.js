import { useCallback, useEffect, useRef, useState } from "react";
import { v4 } from "uuid";
import ChatService from "@/models/chatService";
import {
  startRun,
  awaiting,
  chooseOption,
  answerField,
  skipField,
  answerConsent,
  currentStep,
  goBack,
  leadSubmission,
  finish,
  toStorable,
  fromStorable,
} from "@/flow/runtime";

export const FLOW_RESET_EVENT = "lexppia-embed-reset";

function storageKey(embedId, sessionId) {
  return `allm_${embedId}_${sessionId}_flow`;
}

// sessionStorage: the answers live only as long as this visit, and are gone
// once they are sent. Any failure just means the flow starts over.
function readStored(key) {
  try {
    return JSON.parse(window.sessionStorage.getItem(key));
  } catch {
    return null;
  }
}
function writeStored(key, value) {
  try {
    if (value) window.sessionStorage.setItem(key, JSON.stringify(value));
    else window.sessionStorage.removeItem(key);
  } catch {}
}

/**
 * Guided conversation (#161) of one widget: loads the published flow when the
 * chat opens, runs it locally (no call per step, no model) and sends the
 * contact once, at the end. `mode` is "ai" when the embed has no flow, so
 * everything else behaves exactly as before.
 */
export default function useFlow(settings, sessionId, aiCountRef, flowMode) {
  // Where in the AI conversation a flow message goes (see mergeFlow).
  const at = () => aiCountRef?.current ?? 0;
  const { embedId } = settings;
  const [config, setConfig] = useState({ loading: true, mode: "ai" });
  // One id per attempt to save the contact: a retry after a lost answer
  // cannot store it twice.
  const submissionRef = useRef(v4());
  const [run, setRun] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const sendingRef = useRef(false);
  const key = storageKey(embedId, sessionId);

  useEffect(() => {
    if (!sessionId || flowMode === null || flowMode === undefined) return;
    // The history already told us: no flow, nothing to load.
    if (flowMode === "ai") {
      setConfig({ loading: false, mode: "ai" });
      return;
    }
    let cancelled = false;
    ChatService.fetchFlow(settings).then((body) => {
      if (cancelled) return;
      if (body.mode === "ai") return setConfig({ loading: false, mode: "ai" });
      const stored = fromStorable(body.flow, readStored(key), body.version, 0);
      setRun(stored ?? startRun(body.flow, 0));
      setConfig({
        loading: false,
        mode: body.mode,
        flow: body.flow,
        version: body.version,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [embedId, sessionId, flowMode]);

  // Keep the run for a reload; once it is over only a marker stays.
  useEffect(() => {
    if (!run || !config.flow) return;
    writeStored(key, toStorable(run, config.version));
  }, [run, config.version]);

  const apply = useCallback(
    (fn) => setRun((prev) => (prev ? fn(prev) : prev)),
    [],
  );

  // At an end: send the contact (when this end saves one) and close the run.
  useEffect(() => {
    const { flow } = config;
    if (!flow || !run || run.done || sendingRef.current || error) return;
    if (awaiting(flow, run) !== "end") return;
    const payload = leadSubmission(flow, run);
    if (!payload) {
      setRun(finish(flow, run, at()));
      return;
    }
    sendingRef.current = true;
    setSending(true);
    ChatService.submitLead(settings, sessionId, {
      ...payload.lead,
      consent: true,
      // An end offering «Hablar con una persona» flags the contact (#162).
      ...(currentStep(flow, run)?.persona ? { wantsPerson: true } : {}),
      submissionId: submissionRef.current,
      flow: { version: config.version, answers: payload.answers },
    })
      .then(() => setRun((prev) => (prev ? finish(flow, prev, at()) : prev)))
      .catch((e) => setError(e.message || "error"))
      .finally(() => {
        sendingRef.current = false;
        setSending(false);
      });
  }, [run, config.flow, error]);

  const start = useCallback(
    (stamp) => {
      if (!config.flow) return;
      setError(null);
      submissionRef.current = v4();
      setRun(startRun(config.flow, typeof stamp === "number" ? stamp : at()));
    },
    [config.flow],
  );

  useEffect(() => {
    const onReset = () => start(0);
    window.addEventListener(FLOW_RESET_EVENT, onReset);
    return () => window.removeEventListener(FLOW_RESET_EVENT, onReset);
  }, [start]);

  const { flow } = config;
  return {
    loading: config.loading,
    mode: config.mode,
    flow,
    run,
    sending,
    error,
    retry: () => setError(null),
    restart: () => start(),
    back: () => apply((prev) => goBack(prev)),
    choose: (optionId) =>
      apply((prev) => chooseOption(flow, prev, optionId, at())),
    // Returns the validation problem ("empty" | "invalid") or null.
    answer: (raw) => {
      const result = answerField(flow, run, raw, at());
      if (result.error) return result.error;
      setRun(result.run);
      return null;
    },
    skip: () => apply((prev) => skipField(flow, prev, at())),
    consent: (accepted) =>
      apply((prev) => answerConsent(flow, prev, accepted, at())),
  };
}
