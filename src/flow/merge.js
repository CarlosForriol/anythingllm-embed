// Puts the messages of a guided conversation into the AI chat history, each
// one right after the AI messages that existed when it was written (`at`).
export function mergeFlow(history, transcript) {
  if (!transcript?.length) return history;
  const merged = [];
  let next = 0;
  const flush = (limit) => {
    while (next < transcript.length && transcript[next].at <= limit)
      merged.push({ flow: true, ...transcript[next++] });
  };
  for (let i = 0; i <= history.length; i++) {
    flush(i);
    if (i < history.length) merged.push(history[i]);
  }
  while (next < transcript.length)
    merged.push({ flow: true, ...transcript[next++] });
  return merged;
}
