export type Expression = "neutral" | "smile" | "thinking" | "concern" | "surprise";

/** A small, deterministic emotional read of the current conversation, not an invented event. */
export function expressionFor(text: string): Expression {
  if (
    /sorry|couldn't|cannot|can't|failed|failure|error|blocked|problem|wrong|risk|stopped|rejected|denied|not connected|माफ|समस्या|रोक|गलत|असफल|\boff\b/i.test(
      text,
    )
  )
    return "concern";
  if (/\b(wow|really|unexpected|surprise|kya|sach)\b|[?？]/i.test(text)) return "surprise";
  if (
    /thank|great|good|done|ready|success|approved|completed|welcome|hello|\bhi\b|namaste|happy|शुक्रिया|धन्यवाद|बढ़िया|तैयार|पूरा/i.test(
      text,
    )
  )
    return "smile";
  if (/think|working|plan|analy|consider|सोच|योजना/i.test(text)) return "thinking";
  return "neutral";
}
