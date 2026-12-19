import { useTranslation } from "react-i18next";
import { CalendarCheck } from "@phosphor-icons/react";
import BookingService from "@/models/bookingService";

// Only the exact https page the company configured is ever opened; nothing
// about the visitor travels in the address.
function bookingHref(booking) {
  try {
    const url = new URL(booking?.url);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * «Reservar cita»: opens the company's booking page (Google Calendar or
 * Calendly) in a new tab and counts the click. `variant="footer"` is the
 * discreet one under the conversation, "primary" the one a guided
 * conversation offers at its end.
 */
export default function BookingButton({
  booking,
  settings,
  sessionId,
  variant = "footer",
}) {
  const { t } = useTranslation();
  const href = bookingHref(booking);
  if (!href) return null;

  const base =
    "allm-inline-flex allm-items-center allm-justify-center allm-gap-x-2 allm-font-sans allm-no-underline allm-rounded-full allm-cursor-pointer allm-font-semibold allm-box-border";
  const style =
    variant === "primary"
      ? "allm-px-[16px] allm-py-2 allm-min-h-[44px] allm-bg-lex-button allm-text-lex-button-ink allm-text-[13px] hover:allm-opacity-90"
      : "allm-px-3 allm-py-1 allm-min-h-[32px] allm-bg-transparent allm-border allm-border-solid allm-border-lex-line allm-text-lex-ink allm-text-[12.5px] hover:allm-bg-lex-body";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-booking-button=""
      aria-label={`${booking.label} (${t("chat.opens-new-tab")})`}
      onClick={() => BookingService.click(settings, sessionId)}
      className={`${base} ${style}`}
    >
      <CalendarCheck size={16} weight="bold" aria-hidden="true" />
      {booking.label}
    </a>
  );
}
