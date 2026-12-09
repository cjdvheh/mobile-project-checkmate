import { clampTitle, countChars } from "./text.js";

// 줄 앞의 불릿·체크박스·번호 하나. "1." "1)" "(1)"은 뒤에 숫자가 이어지면(1.5kg) 번호로 보지 않는다.
const MARKER = /^(?:[-–—•·*▪◦○●□☐☑☒✓✔■>]|\(?\d{1,3}[.)](?!\d))\s*/;

// 인식 텍스트 → 할 일 후보 배열 (순수 함수)
export function parseLines(text) {
  const out = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    let line = raw.trim();
    while (MARKER.test(line)) line = line.replace(MARKER, "").trim(); // "□ 1. 운동"처럼 겹친 표시도 제거
    if (countChars(line) < 2) continue; // 빈 줄·한 글자 노이즈
    line = clampTitle(line).trim();
    if (!out.includes(line)) out.push(line);
  }
  return out;
}
