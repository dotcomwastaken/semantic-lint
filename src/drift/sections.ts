/**
 * Extracts one section of a markdown doc: the heading line through (exclusive)
 * the next heading of the same or higher level — deeper subsections are part
 * of the section. A miss returns `undefined`; the caller skips that watch with
 * a notice, because a doc restructure must never fail the build.
 */
export function extractSection(
  markdown: string,
  heading: string, // e.g. "## Route Pattern"
): string | undefined {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return undefined;
  const level = (lines[start]!.trimStart().match(/^#*/) ?? [""])[0]!.length;
  const terminator = new RegExp(`^#{1,${level}} `);
  const end = lines.findIndex((line, i) => i > start && terminator.test(line));
  return (end === -1 ? lines.slice(start) : lines.slice(start, end)).join("\n");
}
