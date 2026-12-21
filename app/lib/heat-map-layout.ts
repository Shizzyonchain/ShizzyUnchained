// Reserve enough whole label slots on each side before dividing spare area by cap.
export const labelWidth = 66;
export const labelHeight = 44;
type Rect = { left: number; top: number; width: number; height: number };

export function heatMapLayout(caps: number[], availableWidth: number) {
  const width = Math.max(labelWidth, Math.floor(availableWidth));
  const columns = Math.floor(width / labelWidth);
  const rows = Math.ceil(caps.length / columns);
  const height = Math.max(Math.min(640, Math.max(460, Math.round(width * 0.44))),
    Math.ceil(rows * labelHeight * (width < 600 ? 1.12 : 1.35)));
  const boxes: Rect[] = [];

  function split(start: number, end: number, rect: Rect) {
    if (end - start === 1) {
      boxes.push(rect);
      return;
    }
    const { left, top, width: w, height: h } = rect;
    const across = w >= 2 * labelWidth && (h < 2 * labelHeight || w / labelWidth >= h / labelHeight);
    const length = across ? w : h;
    const unit = across ? labelWidth : labelHeight;
    const lanes = Math.floor(across ? h / labelHeight : w / labelWidth);
    const total = caps.slice(start, end).reduce((a, b) => a + b, 0);
    let sum = 0, best = Infinity, index = start, cut = 0;
    for (let i = start + 1; i < end; i++) {
      sum += caps[i - 1];
      const min = Math.ceil((i - start) / lanes) * unit;
      const max = length - Math.ceil((end - i) / lanes) * unit;
      if (min > max) continue;
      const target = length * sum / total;
      const size = Math.max(min, Math.min(max, Math.round(target)));
      const score = Math.abs(target - length / 2) + Math.abs(size - target);
      if (score < best) {
        best = score;
        index = i;
        cut = size;
      }
    }
    if (!cut) throw new Error("Insufficient heat map label space");
    split(start, index, across ? { ...rect, width: cut } : { ...rect, height: cut });
    split(index, end, across ? { ...rect, left: left + cut, width: w - cut }
      : { ...rect, top: top + cut, height: h - cut });
  }
  if (caps.length) split(0, caps.length, { left: 0, top: 0, width, height });
  return { height, boxes };
}
