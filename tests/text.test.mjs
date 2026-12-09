// 실행: node --no-warnings tests/text.test.mjs
import assert from "node:assert/strict";
import { clampTitle, countChars } from "../src/utils/text.js";

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

test("한글 100자는 그대로, 101자는 100자로", () => {
  const s = "가".repeat(100);
  assert.equal(countChars(s), 100);
  assert.equal(clampTitle(s), s);
  assert.equal(clampTitle(s + "나"), s);
});

test("정확히 100자/101자 경계", () => {
  assert.equal(clampTitle("a".repeat(100)).length, 100);
  assert.equal(clampTitle("a".repeat(101)), "a".repeat(100));
});

test("이모지는 한 글자로 세고 중간에 자르지 않음", () => {
  const family = "👨‍👩‍👧";
  assert.equal(countChars("👍"), 1);
  assert.equal(countChars(family), 1);
  const s = "a".repeat(99) + family + "👍";
  assert.equal(clampTitle(s), "a".repeat(99) + family);
  assert.equal(clampTitle("a".repeat(99) + "👍👍"), "a".repeat(99) + "👍");
});

test("빈 문자열과 공백만 입력", () => {
  assert.equal(countChars(""), 0);
  assert.equal(clampTitle(""), "");
  assert.equal(clampTitle("   "), "   ");
  assert.equal(countChars("   ".trim()), 0);
});

console.log(`\n${passed} passed`);
