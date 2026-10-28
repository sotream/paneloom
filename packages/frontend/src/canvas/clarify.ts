/** The request plus one clarification line, cut from the request so the whole stays within `limit` characters. */
export function withClarification(base: string, question: string, option: string, limit: number): string {
  const line = `Clarification: ${question} - ${option}`.slice(0, limit);
  const sep = "\n\n";
  const room = limit - sep.length - line.length;
  return room > 0 ? `${base.slice(0, room)}${sep}${line}` : line;
}
