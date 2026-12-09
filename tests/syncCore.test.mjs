// 실행: node tests/syncCore.test.mjs
import assert from "node:assert/strict";
import {
  generateSyncCode, normalizeSyncCode, newTaskId, migrateStored, touch, toRemote,
  mergeRemoteTasks, markPushed, mergeRemoteCategories, ensureCategoriesExist, visibleOnly, pendingCount,
} from "../src/utils/syncCore.js";

let n = 0;
const test = (name, fn) => { fn(); n += 1; console.log("ok -", name); };

test("동기화 코드: 12자, 헷갈리는 글자 없음, 입력 정리, 기존 8자 코드 호환", () => {
  const c = generateSyncCode();
  assert.match(c, /^[A-HJKMNP-Z2-9]{12}$/);
  assert.equal(normalizeSyncCode(c), c);
  assert.equal(normalizeSyncCode("ABCD-2345"), "ABCD2345");
  assert.equal(normalizeSyncCode(" abcd-2345 "), "ABCD2345");
  assert.equal(normalizeSyncCode("ab"), null);
  assert.equal(normalizeSyncCode("가나다라마바사"), null);
});

test("id는 문자열이고 겹치지 않음", () => {
  const ids = new Set(Array.from({ length: 500 }, () => newTaskId()));
  assert.equal(ids.size, 500);
  assert.equal(typeof [...ids][0], "string");
  // 같은 시각에 만들어도 겹치지 않고, 기존 형식("시각-4글자", 숫자)과 모양이 달라 섞여도 겹치지 않음
  const same = new Set(Array.from({ length: 1000 }, () => newTaskId(1700000000000)));
  assert.equal(same.size, 1000);
  assert.match(newTaskId(1700000000000), /^1700000000000-[0-9a-z]{12}$/);
});

test("MP2 저장 데이터(version 1) 마이그레이션", () => {
  const m = migrateStored({ version: 1, tasks: [{ id: 3, title: "a", category: "x", done: false }], categories: [{ name: "x", color: "#fff" }] });
  assert.equal(m.tasks[0].id, "3");
  assert.equal(m.tasks[0].updatedAt, 0);
  assert.equal(m.tasks[0].dirty, false);
  assert.equal(m.syncCode, null);
  assert.equal(migrateStored({ version: 9, tasks: [], categories: [] }), null);
  assert.equal(migrateStored(null), null);
  assert.equal(migrateStored({ version: 1, tasks: "x", categories: [] }), null);
});

test("touch: dirty 표시, updatedAt은 항상 증가", () => {
  const t0 = { id: "1", title: "a", category: "x", done: false, updatedAt: 1000, deleted: false, dirty: false };
  const t1 = touch(t0, { done: true }, 1000); // 같은 시각이어도
  assert.equal(t1.dirty, true);
  assert.equal(t1.updatedAt, 1001);
  assert.equal(t0.dirty, false); // 원본 불변
});

test("toRemote: 로컬 전용 필드 제외", () => {
  const r = toRemote({ id: "1", title: "a", category: "x", done: true, deleted: false, updatedAt: 5, dirty: true });
  assert.deepEqual(Object.keys(r).sort(), ["category", "deleted", "done", "title", "updatedAt"]);
});

test("병합: 서버에만 있는 항목은 추가(기기 B 동기화)", () => {
  const out = mergeRemoteTasks([], [{ id: "a", title: "A", category: "x", done: false, updatedAt: 10 }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].dirty, false);
});

test("병합: 서버가 더 최신이면 서버 값 채택", () => {
  const local = [{ id: "a", title: "old", category: "x", done: false, updatedAt: 10, deleted: false, dirty: false }];
  const out = mergeRemoteTasks(local, [{ id: "a", title: "new", category: "x", done: true, updatedAt: 20 }]);
  assert.equal(out[0].title, "new");
  assert.equal(out[0].done, true);
});

test("병합: 로컬이 더 최신(오프라인 수정)이면 로컬 유지 + dirty 유지", () => {
  const local = [{ id: "a", title: "mine", category: "x", done: false, updatedAt: 30, deleted: false, dirty: true }];
  const out = mergeRemoteTasks(local, [{ id: "a", title: "theirs", category: "x", done: false, updatedAt: 20 }]);
  assert.equal(out[0].title, "mine");
  assert.equal(out[0].dirty, true);
  assert.equal(out, local); // 바뀐 게 없으면 같은 배열(불필요한 렌더 방지)
});

test("병합: 같은 버전이 서버에 이미 있으면 dirty 해제", () => {
  const local = [{ id: "a", title: "A", category: "x", done: false, updatedAt: 10, deleted: false, dirty: true }];
  const out = mergeRemoteTasks(local, [{ id: "a", title: "A", category: "x", done: false, updatedAt: 10 }]);
  assert.equal(out[0].dirty, false);
});

test("삭제(tombstone)가 다른 기기로 전파되고 화면에서는 숨겨짐", () => {
  const local = [{ id: "a", title: "A", category: "x", done: false, updatedAt: 10, deleted: false, dirty: false }];
  const out = mergeRemoteTasks(local, [{ id: "a", title: "A", category: "x", done: false, deleted: true, updatedAt: 40 }]);
  assert.equal(out[0].deleted, true);
  assert.equal(visibleOnly(out).length, 0);
});

test("오프라인 작성 → 온라인 복귀: dirty 항목만 올라가고, 올리는 중 다시 수정한 항목은 dirty 유지", () => {
  let tasks = [
    { id: "a", title: "A", category: "x", done: false, updatedAt: 10, deleted: false, dirty: false },
    { id: "b", title: "B", category: "x", done: false, updatedAt: 11, deleted: false, dirty: true },
    { id: "c", title: "C", category: "x", done: false, updatedAt: 12, deleted: false, dirty: true },
  ];
  assert.equal(pendingCount(tasks, false), 2);
  const toPush = tasks.filter((t) => t.dirty);
  // 올리는 동안 c를 다시 수정
  tasks = tasks.map((t) => (t.id === "c" ? touch(t, { title: "C2" }, 100) : t));
  tasks = markPushed(tasks, toPush);
  assert.equal(tasks.find((t) => t.id === "b").dirty, false);
  assert.equal(tasks.find((t) => t.id === "c").dirty, true);
  assert.equal(pendingCount(tasks, true), 2);
});

test("두 기기 합치기: 서로 다른 항목은 합쳐지고 같은 항목은 최신 기준", () => {
  const A = [
    { id: "1", title: "공통", category: "x", done: false, updatedAt: 5, deleted: false, dirty: true },
    { id: "a1", title: "A만", category: "x", done: false, updatedAt: 6, deleted: false, dirty: true },
  ];
  const remoteFromB = [
    { id: "1", title: "공통(B 수정)", category: "x", done: true, updatedAt: 9 },
    { id: "b1", title: "B만", category: "x", done: false, updatedAt: 7 },
  ];
  const merged = mergeRemoteTasks(A, remoteFromB);
  assert.deepEqual(merged.map((t) => t.id).sort(), ["1", "a1", "b1"]);
  assert.equal(merged.find((t) => t.id === "1").title, "공통(B 수정)");
  assert.equal(merged.find((t) => t.id === "a1").dirty, true); // 아직 서버에 없음 → 올라가야 함
});

test("카테고리: 최신 쪽 채택, 서버 값이 없으면 유지", () => {
  const local = { categories: [{ name: "a", color: "#1" }], updatedAt: 10, dirty: false };
  assert.equal(mergeRemoteCategories(local, null), local);
  const r = mergeRemoteCategories(local, { categories: [{ name: "b", color: "#2" }], updatedAt: 20 });
  assert.equal(r.categories[0].name, "b");
  const keep = mergeRemoteCategories({ ...local, updatedAt: 30, dirty: true }, { categories: [{ name: "b", color: "#2" }], updatedAt: 20 });
  assert.equal(keep.categories[0].name, "a");
  assert.equal(keep.dirty, true);
});

test("없는 카테고리를 가리키는 할 일은 화면에서 첫 카테고리로 보정", () => {
  const tasks = [{ id: "a", category: "삭제된", title: "t", done: false, updatedAt: 1, deleted: false, dirty: false }];
  const out = ensureCategoriesExist(tasks, [{ name: "업무", color: "#1" }]);
  assert.equal(out[0].category, "업무");
});

console.log(`\n${n}개 테스트 통과`);
