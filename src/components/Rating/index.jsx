import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { ThumbsUp, ThumbsDown } from "@phosphor-icons/react";
import { embedderSettings } from "@/main";
import RatingService from "@/models/ratingService";
import { nextRating } from "@/utils/rating";

function currentSessionId() {
  const embedId = embedderSettings.settings.embedId;
  return window.localStorage.getItem(`allm_${embedId}_session_id`) || "";
}

/**
 * Thumbs under an assistant answer (#160). Optional (the visitor may ignore
 * it), changeable (click the other thumb, or the same one to take it back),
 * keyboard operable (real buttons, aria-pressed) and sized for touch. Colors
 * come from the widget's tokens, so it follows the client's theme.
 */
export default function Rating({ ratingId, initial = null }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const choose = async (clicked) => {
    if (busy) return;
    const wanted = nextRating(value, clicked);
    const previous = value;
    setValue(wanted); // optimistic; rolled back if the server says no
    setBusy(true);
    setNote("");
    const result = await RatingService.rate(
      embedderSettings.settings,
      currentSessionId(),
      ratingId,
      wanted,
    );
    setBusy(false);
    if (!result.ok) {
      setValue(previous);
      setNote(t("rating.error"));
      return;
    }
    setNote(wanted ? t("rating.thanks") : "");
  };

  const button = (kind, Icon) => {
    const active = value === kind;
    return (
      <button
        type="button"
        aria-pressed={active}
        aria-label={t(kind === "up" ? "rating.up" : "rating.down")}
        title={t(kind === "up" ? "rating.up" : "rating.down")}
        disabled={busy}
        onClick={() => choose(kind)}
        className={`allm-border-none allm-bg-transparent allm-cursor-pointer allm-inline-flex allm-items-center allm-justify-center allm-w-9 allm-h-9 allm-rounded-full allm-transition-colors hover:allm-bg-lex-surface-hover focus-visible:allm-outline focus-visible:allm-outline-2 focus-visible:allm-outline-offset-1 focus-visible:allm-outline-lex-accent disabled:allm-opacity-60 ${
          active ? "allm-text-lex-accent" : "allm-text-lex-ink-faint"
        }`}
      >
        <Icon size={18} weight={active ? "fill" : "regular"} />
      </button>
    );
  };

  return (
    <div
      role="group"
      aria-label={t("rating.label")}
      className="allm-flex allm-items-center allm-gap-x-1 allm-mx-[8px] allm-mt-0.5 allm-font-sans"
    >
      {button("up", ThumbsUp)}
      {button("down", ThumbsDown)}
      <span
        role="status"
        aria-live="polite"
        className="allm-text-[11px] allm-text-lex-ink-faint allm-ml-1"
      >
        {note}
      </span>
    </div>
  );
}
