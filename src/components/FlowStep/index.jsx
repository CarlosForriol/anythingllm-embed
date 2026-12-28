import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { embedderSettings } from "@/main";
import { honeypot, HONEYPOT_ATTRS, OFFSCREEN } from "@/utils/antibot";
import {
  currentStep,
  awaiting,
  canGoBack,
  safeUrl,
  stepById,
} from "@/flow/runtime";
import BookingButton from "@/components/BookingButton";

// Choice chips: outlined in the brand button color so they read as tappable
// and never as another message bubble. Hover/focus fills with the button
// color and its own ink color (the embed settings keep that pair legible).
const pill =
  "allm-cursor-pointer allm-font-sans allm-px-3 allm-py-[6px] allm-min-h-[40px] allm-rounded-full allm-bg-transparent allm-border allm-border-solid allm-border-[color:var(--lex-choice)] allm-text-[color:var(--lex-choice)] allm-text-[13px] allm-font-semibold allm-text-left allm-transition-colors hover:allm-bg-lex-button hover:allm-border-lex-button hover:allm-text-lex-button-ink focus-visible:allm-bg-lex-button focus-visible:allm-text-lex-button-ink focus-visible:allm-outline focus-visible:allm-outline-2 focus-visible:allm-outline-offset-2 focus-visible:allm-outline-[color:var(--lex-choice)] disabled:allm-opacity-50 disabled:allm-cursor-default disabled:hover:allm-bg-transparent disabled:hover:allm-text-[color:var(--lex-choice)] disabled:hover:allm-border-[color:var(--lex-choice)]";
const primary =
  "allm-border-none allm-cursor-pointer allm-font-sans allm-px-[16px] allm-py-2 allm-min-h-[44px] allm-rounded-full allm-bg-lex-button allm-text-lex-button-ink allm-text-[13px] allm-font-semibold hover:allm-opacity-90 disabled:allm-opacity-50 disabled:allm-cursor-default";
const linkButton =
  "allm-border-none allm-bg-transparent allm-cursor-pointer allm-font-sans allm-px-1 allm-py-2 allm-min-h-[44px] allm-text-[13px] allm-text-lex-ink-muted allm-underline hover:allm-text-lex-ink";
const inputClass =
  "allm-w-full allm-box-border allm-rounded-[14px] allm-border allm-border-lex-input-border allm-bg-lex-input allm-text-lex-input-ink allm-px-3 allm-py-[10px] allm-text-[14px] allm-font-sans focus:allm-outline-none focus:allm-border-lex-accent";

// Plain text only: the flow text is never run through the markdown renderer.
function Text({ text }) {
  return (
    <span className="allm-whitespace-pre-line allm-text-sm allm-leading-[20px]">
      {text}
    </span>
  );
}

function Link({ link }) {
  const url = link && safeUrl(link.url);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="allm-mt-1 allm-text-sm allm-text-lex-accent allm-underline"
    >
      {link.label}
    </a>
  );
}

/** One message of the guided conversation, in the same bubbles as the chat. */
export function FlowBubble({ item }) {
  const { t } = useTranslation();
  const bot = item.role === "bot";
  const text = item.text ?? (item.key ? t(`flow.${item.key}`) : "");
  return (
    <div className="allm-py-[5px]">
      <div
        className={`allm-flex allm-items-start allm-w-full allm-h-fit ${
          bot ? "allm-justify-start" : "allm-justify-end"
        }`}
      >
        <div
          style={{ wordBreak: "break-word" }}
          className={`allm-py-[11px] allm-px-4 allm-flex allm-flex-col allm-font-sans ${
            bot
              ? `${embedderSettings.ASSISTANT_STYLES.base} allm-anything-llm-assistant-message`
              : `${embedderSettings.USER_STYLES.base} allm-anything-llm-user-message`
          }`}
        >
          <Text text={text} />
          <Link link={item.link} />
        </div>
      </div>
    </div>
  );
}

function Question({ id, text }) {
  return (
    <div className="allm-flex allm-items-start allm-w-full allm-justify-start">
      <div
        id={id}
        style={{ wordBreak: "break-word" }}
        className={`allm-py-[11px] allm-px-4 allm-flex allm-flex-col allm-font-sans ${embedderSettings.ASSISTANT_STYLES.base} allm-anything-llm-assistant-message`}
      >
        <Text text={text} />
      </div>
    </div>
  );
}

function FieldForm({ step, flow, hybrid, busy, labelId }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState(null);
  const inputRef = useRef(null);
  const kind = step.kind;
  const inputProps = {
    name: { type: "text", autoComplete: "name", maxLength: 100 },
    phone: {
      type: "tel",
      autoComplete: "tel",
      inputMode: "tel",
      maxLength: 30,
    },
    email: {
      type: "email",
      autoComplete: "email",
      inputMode: "email",
      maxLength: 254,
    },
    business: { type: "text", autoComplete: "organization", maxLength: 120 },
    text: { maxLength: 500 },
  }[kind];

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, [step.id]);

  const submit = (event) => {
    event.preventDefault();
    const result = flow.answer(value);
    if (result) {
      setProblem(result === "empty" ? "error-empty" : `error-${kind}`);
      inputRef.current?.focus();
      return;
    }
    setValue("");
    setProblem(null);
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="allm-flex allm-flex-col allm-gap-y-2 allm-mx-[12px]"
    >
      {kind === "text" ? (
        <textarea
          ref={inputRef}
          rows={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-labelledby={labelId}
          aria-invalid={Boolean(problem)}
          className={`${inputClass} allm-resize-none`}
          {...inputProps}
        />
      ) : (
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-labelledby={labelId}
          aria-invalid={Boolean(problem)}
          className={inputClass}
          {...inputProps}
        />
      )}
      <input
        {...HONEYPOT_ATTRS}
        defaultValue=""
        onChange={(e) => {
          honeypot.value = e.target.value;
        }}
        style={OFFSCREEN}
      />
      {problem && (
        <p
          role="alert"
          className="allm-m-0 allm-text-xs allm-text-lex-danger-ink"
        >
          {t(`flow.${problem}`, { defaultValue: t("flow.error-invalid") })}
        </p>
      )}
      <div className="allm-flex allm-flex-wrap allm-items-center allm-gap-2">
        <button type="submit" disabled={busy} className={primary}>
          {t("flow.send")}
        </button>
        {step.optional && (
          <button
            type="button"
            disabled={busy}
            onClick={() => flow.skip()}
            className={pill}
          >
            {t("flow.skip")}
          </button>
        )}
        {hybrid && (
          <button
            type="button"
            className={linkButton}
            onClick={() => document.getElementById("message-input")?.focus()}
          >
            {t("flow.other-question")}
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * What the visitor can do right now: the pending question with its options,
 * field or consent, plus "back" and "start again". In hybrid mode it sits
 * under whatever the AI answered, so the visitor can pick the thread up again.
 */
export function FlowControls({
  flow,
  settings,
  sessionId = null,
  booking = null,
  busy = false,
}) {
  const { t } = useTranslation();
  const labelId = useId();
  const ref = useRef(null);
  const first = useRef(true);
  const { run, mode } = flow;
  const hybrid = mode === "hybrid";
  const kind = awaiting(flow.flow, run);
  const step = currentStep(flow.flow, run);

  // Move focus to the new step after the visitor acts, never on first show.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (kind !== "field") ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [run.current, run.done, flow.error, flow.sending]);

  const footer = (
    <div className="allm-flex allm-flex-wrap allm-items-center allm-gap-x-3 allm-mx-[12px]">
      {canGoBack(run) && (
        <button
          type="button"
          className={linkButton}
          onClick={() => flow.back()}
          disabled={busy || flow.sending}
        >
          {t("flow.back")}
        </button>
      )}
      {(canGoBack(run) || run.declined) && (
        <button
          type="button"
          className={linkButton}
          onClick={() => flow.restart()}
          disabled={busy || flow.sending}
        >
          {t("flow.restart")}
        </button>
      )}
      {hybrid && kind !== "field" && !run.done && (
        <button
          type="button"
          className={linkButton}
          onClick={() => document.getElementById("message-input")?.focus()}
        >
          {t("flow.other-question")}
        </button>
      )}
    </div>
  );

  let body = null;
  if (run.done) {
    // An end that offers the booking page shows its button under the message.
    const offersBooking =
      !run.declined && booking && stepById(flow.flow, run.endId)?.booking;
    body = run.declined ? null : (
      <>
        <p ref={ref} tabIndex={-1} className="allm-sr-only">
          {t("flow.finished")}
        </p>
        {offersBooking && (
          <div className="allm-mx-[12px]">
            <BookingButton
              booking={booking}
              settings={settings}
              sessionId={sessionId}
              variant="primary"
            />
          </div>
        )}
      </>
    );
  } else if (flow.sending) {
    body = (
      <p
        ref={ref}
        tabIndex={-1}
        role="status"
        className="allm-m-0 allm-mx-[12px] allm-text-sm allm-text-lex-ink-muted"
      >
        {t("flow.sending")}
      </p>
    );
  } else if (flow.error) {
    body = (
      <div
        ref={ref}
        tabIndex={-1}
        role="alert"
        className="allm-flex allm-flex-col allm-gap-y-2 allm-mx-[12px]"
      >
        <p className="allm-m-0 allm-text-sm allm-text-lex-danger-ink">
          {flow.error && flow.error !== "error"
            ? flow.error
            : t("flow.send-error")}
        </p>
        <div>
          <button type="button" className={primary} onClick={flow.retry}>
            {t("flow.retry")}
          </button>
        </div>
      </div>
    );
  } else if (step?.type === "options") {
    body = (
      <>
        <Question id={labelId} text={step.text} />
        <div
          ref={ref}
          tabIndex={-1}
          role="group"
          aria-labelledby={labelId}
          className="allm-flex allm-flex-wrap allm-gap-2 allm-mt-1 allm-mx-[12px] focus:allm-outline-none"
        >
          {step.options.map((option) => (
            <button
              key={option.id}
              type="button"
              disabled={busy}
              onClick={() => flow.choose(option.id)}
              className={pill}
            >
              {option.label}
            </button>
          ))}
        </div>
      </>
    );
  } else if (step?.type === "field") {
    body = (
      <>
        <Question id={labelId} text={step.text} />
        <FieldForm
          step={step}
          flow={flow}
          hybrid={hybrid}
          busy={busy}
          labelId={labelId}
        />
      </>
    );
  } else if (step?.type === "consent") {
    const privacyUrl = settings.privacyUrl && safeUrl(settings.privacyUrl);
    body = (
      <>
        <Question id={labelId} text={step.text} />
        <div
          ref={ref}
          tabIndex={-1}
          role="group"
          aria-labelledby={labelId}
          className="allm-flex allm-flex-col allm-gap-y-2 allm-mx-[12px] focus:allm-outline-none"
        >
          {privacyUrl && (
            <a
              href={privacyUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="allm-text-xs allm-text-lex-accent allm-underline"
            >
              {t("chat.privacy-policy")}
            </a>
          )}
          <div className="allm-flex allm-flex-wrap allm-gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => flow.consent(true)}
              className={primary}
            >
              {t("flow.consent-accept")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => flow.consent(false)}
              className={pill}
            >
              {t("flow.consent-decline")}
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      data-flow-controls=""
      className="allm-flex allm-flex-col allm-gap-y-2 allm-py-[5px]"
    >
      {body}
      {footer}
    </div>
  );
}
