// 사용자가 보는 글자(grapheme) 단위. Intl.Segmenter가 없는 환경에서는 코드포인트 단위로 대신 센다.
const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

const toChars = (text) => (segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text));

export const countChars = (text) => toChars(text).length;

export function clampTitle(text, max = 100) {
  const chars = toChars(text);
  return chars.length > max ? chars.slice(0, max).join("") : text;
}
