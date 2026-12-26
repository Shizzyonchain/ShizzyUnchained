export function StoryCopy({ text }: { text: string }) {
  const paragraphs = text.split(/\r?\n\s*\r?\n/).map(part => part.trim()).filter(Boolean);
  return paragraphs.map((part, index) => (
    <p className="story-copy" key={index}>{part}</p>
  ));
}
