export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Fade an element, and take it out of reach while it cannot be seen. */
export function setShown(element: HTMLElement, opacity: number) {
  element.style.opacity = opacity.toFixed(2);
  element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
}

/** Left, top, width and height. */
export type Box = [number, number, number, number];

export const isClear = ([x, y, w, h]: Box, [px, py, pw, ph]: Box) =>
  x > px + pw + 8 || x + w + 8 < px || y > py + ph + 2 || y + h + 2 < py;

/** Where an element is inside another one. */
export function boxIn(frame: DOMRect, element: Element): Box {
  const box = element.getBoundingClientRect();
  return [box.left - frame.left, box.top - frame.top, box.width, box.height];
}
