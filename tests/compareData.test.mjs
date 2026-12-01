// 실행: node --no-warnings tests/compareData.test.mjs
import assert from "node:assert/strict";
import { compareLists } from "../src/utils/compareData.js";

const t = (id, title, extra = {}) => ({
  id, title, category: "업무", done: false, deleted: false, updatedAt: 10, dirty: false, ...extra,
});
const cats = (...names) => names.map((name) => ({ name, color: "#000" }));
let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

test("이 기기에만 / 서버에만 / 같음 분류", () => {
  const r = compareLists({
    localTasks: [t("a", "A"), t("b", "B")],
    remoteTasks: [t("b", "B"), t("c", "C")],
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  assert.deepEqual(r.onlyLocal.map((x) => x.id), ["a"]);
  assert.deepEqual(r.onlyRemote.map((x) => x.id), ["c"]);
  assert.equal(r.sameCount, 1);
  assert.equal(r.different.length, 0);
  assert.equal(r.mergeCount, 3);
  assert.equal(r.replaceCount, 2);
  assert.equal(r.hasDifference, true);
});

test("내용이 다른 항목과 더 최근인 쪽", () => {
  const r = compareLists({
    localTasks: [t("a", "A", { done: true, updatedAt: 5 }), t("b", "B옛", { updatedAt: 30 })],
    remoteTasks: [t("a", "A", { updatedAt: 20 }), t("b", "B", { updatedAt: 10 })],
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  const byId = Object.fromEntries(r.different.map((d) => [d.id, d.newer]));
  assert.deepEqual(byId, { a: "remote", b: "local" });
  assert.equal(r.mergeCount, 2);
});

test("삭제 표시는 비교에서 빼고, 합치기 결과에는 반영", () => {
  const r = compareLists({
    localTasks: [t("a", "A", { updatedAt: 5 }), t("x", "X", { deleted: true })],
    remoteTasks: [t("a", "A", { deleted: true, updatedAt: 9 })], // 서버에서 더 나중에 삭제됨
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  assert.equal(r.localCount, 1);
  assert.equal(r.remoteCount, 0);
  assert.deepEqual(r.onlyLocal.map((x) => x.id), ["a"]); // 서버 화면에는 없음
  assert.equal(r.mergeCount, 0); // 합치면 서버의 더 최근 삭제가 이긴다
});

test("제목이 같은 다른 항목은 중복 가능으로 표시(공백·대소문자 무시)", () => {
  const r = compareLists({
    localTasks: [t("a", "장보기 "), t("b", "Run")],
    remoteTasks: [t("c", "장보기"), t("d", "run")],
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  assert.deepEqual(r.duplicateTitles.sort(), ["Run", "장보기"]);
});

test("카테고리 차이, 서버 카테고리가 없을 때", () => {
  const r = compareLists({
    localTasks: [], remoteTasks: [],
    localCategories: cats("업무", "운동"), remoteCategories: cats("업무", "공부"),
  });
  assert.deepEqual(r.onlyLocalCategories, ["운동"]);
  assert.deepEqual(r.onlyRemoteCategories, ["공부"]);
  const none = compareLists({ localTasks: [], remoteTasks: [], localCategories: cats("업무"), remoteCategories: null });
  assert.deepEqual(none.onlyLocalCategories, ["업무"]);
});

test("차이가 없으면 hasDifference=false", () => {
  const r = compareLists({
    localTasks: [t("a", "A")], remoteTasks: [t("a", "A")],
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  assert.equal(r.hasDifference, false);
});

test("서버 문서의 숫자 id도 문자열로 맞춰 비교", () => {
  const r = compareLists({
    localTasks: [t("1", "A")], remoteTasks: [{ id: 1, title: "A", category: "업무", done: false, deleted: false, updatedAt: 10 }],
    localCategories: cats("업무"), remoteCategories: cats("업무"),
  });
  assert.equal(r.sameCount, 1);
});

test("많은 데이터(각 5,000개)도 빠르게 계산", () => {
  const local = Array.from({ length: 5000 }, (_, i) => t(`L${i}`, `할 일 ${i}`, { updatedAt: i }));
  const remote = Array.from({ length: 5000 }, (_, i) => t(i < 2500 ? `L${i}` : `R${i}`, `할 일 ${i}`, { updatedAt: i + 1 }));
  const start = Date.now();
  const r = compareLists({ localTasks: local, remoteTasks: remote, localCategories: cats("업무"), remoteCategories: cats("업무") });
  const ms = Date.now() - start;
  assert.equal(r.onlyLocal.length, 2500);
  assert.equal(r.onlyRemote.length, 2500);
  assert.equal(r.mergeCount, 7500);
  assert.ok(ms < 1000, `너무 느림: ${ms}ms`);
});

console.log(`\n${passed}개 테스트 통과`);
