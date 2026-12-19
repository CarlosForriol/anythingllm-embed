import { useTranslation } from "react-i18next";
import { Headset } from "@phosphor-icons/react";
import { PERSONA_OPEN_EVENT } from "@/utils/leadForm";

/**
 * «Hablar con una persona» (#162): not live chat, it opens the contact form
 * so the company can get back to the visitor. Discreet, next to the booking
 * button, never over the conversation.
 */
export default function PersonaButton() {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-persona-button=""
      onClick={() => window.dispatchEvent(new CustomEvent(PERSONA_OPEN_EVENT))}
      className="allm-inline-flex allm-items-center allm-justify-center allm-gap-x-2 allm-font-sans allm-rounded-full allm-cursor-pointer allm-font-semibold allm-box-border allm-px-3 allm-py-1 allm-min-h-[32px] allm-bg-transparent allm-border allm-border-solid allm-border-lex-line allm-text-lex-ink allm-text-[12.5px] hover:allm-bg-lex-body"
    >
      <Headset size={16} weight="bold" aria-hidden="true" />
      {t("chat.talk-to-person")}
    </button>
  );
}
