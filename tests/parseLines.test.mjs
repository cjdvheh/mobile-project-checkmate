// 실행: node --no-warnings tests/parseLines.test.mjs
// 시험 문자열은 직접 만든 가짜 메모(실명·연락처 없음)
import assert from "node:assert/strict";
import { parseLines } from "../src/utils/parseLines.js";

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

test("기본 메모: 불릿·번호·체크박스 제거", () => {
  assert.deepEqual(parseLines("- 우유 사기\n1. 과제 제출\n□ 운동하기"), ["우유 사기", "과제 제출", "운동하기"]);
});

test("여러 표시 형식과 겹친 표시", () => {
  const text = "• 장보기\n* 빨래 개기\n2) 책 반납\n(3) 화분 물 주기\n☐ 1. 방 청소\n☑ 영수증 정리";
  assert.deepEqual(parseLines(text), ["장보기", "빨래 개기", "책 반납", "화분 물 주기", "방 청소", "영수증 정리"]);
});

test("앞뒤 공백·빈 줄·CRLF 제거", () => {
  assert.deepEqual(parseLines("\n   설거지   \r\n\r\n  \t\n분리수거\n"), ["설거지", "분리수거"]);
});

test("2글자 미만 노이즈 제거", () => {
  assert.deepEqual(parseLines("가\n-\n.\n□\n1.\n물\n산책"), ["산책"]);
});

test("중복 제거(표시만 다른 같은 줄 포함)", () => {
  assert.deepEqual(parseLines("- 우유 사기\n우유 사기\n• 우유 사기\n빵 사기"), ["우유 사기", "빵 사기"]);
});

test("100자 넘는 줄은 100자로 자름(이모지 깨짐 없음)", () => {
  const [a, b] = parseLines(`- ${"가".repeat(120)}\n${"나".repeat(99)}👍👍`);
  assert.equal(a, "가".repeat(100));
  assert.equal(b, `${"나".repeat(99)}👍`);
});

test("숫자로 시작하는 내용은 지우지 않음", () => {
  assert.deepEqual(parseLines("2024년 계획 세우기\n1.5kg 쌀 사기\n3시 회의"), ["2024년 계획 세우기", "1.5kg 쌀 사기", "3시 회의"]);
});

test("빈 입력·인식 실패 값", () => {
  assert.deepEqual(parseLines(""), []);
  assert.deepEqual(parseLines(undefined), []);
  assert.deepEqual(parseLines("   \n\n"), []);
});

console.log(`\n${passed} passed`);
