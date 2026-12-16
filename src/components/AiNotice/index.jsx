import { useTranslation } from "react-i18next";
import { resolveAiNotice, normalizePrivacyUrl } from "@/utils/aiNotice";

// Aviso de que se habla con una IA (art. 50.1 Reglamento (UE) 2024/1689).
// Siempre visible con el chat abierto, sobre la conversación; no hay ajuste
// para ocultarlo. Ver docs/aviso-ia.md del repo base.
export default function AiNotice({ settings = {} }) {
  const { t } = useTranslation();
  const text = resolveAiNotice(settings.aiNotice, t("chat.ai-notice"));
  const privacyUrl = normalizePrivacyUrl(settings.privacyUrl);

  return (
    <div
      role="note"
      aria-label={t("chat.ai-notice-label")}
      id="lexppia-ai-notice"
      className="allm-flex-shrink-0 allm-px-4 allm-py-2 allm-bg-lex-window allm-border-0 allm-border-b allm-border-solid allm-border-lex-line"
    >
      <p className="allm-m-0 allm-font-sans allm-text-[12px] allm-leading-[1.35] allm-text-lex-ink-muted allm-text-center">
        {text}
        {privacyUrl && (
          <>
            {" "}
            <a
              href={privacyUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="allm-text-lex-accent allm-underline"
            >
              {t("chat.privacy-policy")}
            </a>
          </>
        )}
      </p>
    </div>
  );
}
