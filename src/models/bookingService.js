// Counts a click on the booking button (lexppia-anythingllm #162). Fire and
// forget: a failed count never gets in the way of opening the page.
const BookingService = {
  click: function (embedSettings, sessionId) {
    const { baseApiUrl, embedId } = embedSettings;
    try {
      fetch(`${baseApiUrl}/${embedId}/booking-click`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  },
};

export default BookingService;
