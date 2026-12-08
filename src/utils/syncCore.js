// 동기화 핵심 로직 (순수 함수). Firebase·React에 의존하지 않아 node로 바로 테스트할 수 있음.
//
// 충돌 처리 방침: last-write-wins
//   - 할 일마다 updatedAt(수정 시각, ms)을 두고, 같은 id가 양쪽에 있으면 updatedAt이 더 큰 쪽을 채택한다.
//   - 삭제는 지우지 않고 deleted:true 로 표시(tombstone)해서 다른 기기에도 전파한다.
//   - dirty:true 는 "아직 서버에 올리지 못한 변경"이다. 오프라인에서 만든 항목이 이 표시로 남아 있다가
//     온라인이 되면 올라간다. (앱을 꺼도 AsyncStorage에 저장되므로 사라지지 않음)

export const STORAGE_VERSION = 2;

// 헷갈리기 쉬운 글자(0/O, 1/I/L)를 뺀 동기화 코드 문자
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const ID_CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";

// 암호학적 난수(crypto.getRandomValues)로 chars 중 n글자를 고른다. 나머지 편향이 없게 256의 배수 밖 값은 버린다.
// shortcut: crypto가 없는 런타임에서는 Math.random으로 대신한다(예측 가능). 앱에서 보장하려면 expo-crypto 등으로 교체.
export function randomChars(chars, n) {
  const getBytes = globalThis.crypto?.getRandomValues
    ? (len) => globalThis.crypto.getRandomValues(new Uint8Array(len))
    : (len) => Uint8Array.from({ length: len }, () => Math.floor(Math.random() * 256));
  const limit = 256 - (256 % chars.length);
  let out = "";
  while (out.length < n) {
    for (const b of getBytes(n * 2)) {
      if (b < limit && out.length < n) out += chars[b % chars.length];
    }
  }
  return out;
}

// 12자 = 31^12 ≈ 7.9×10^17가지(약 59비트). 이미 쓰고 있는 8자 코드도 normalizeSyncCode가 그대로 받는다.
export function generateSyncCode() {
  return randomChars(CODE_CHARS, 12);
}

// 입력값 정리: 공백·하이픈 제거, 대문자. 형식이 맞지 않으면 null
export function normalizeSyncCode(input) {
  const code = String(input ?? "").replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z0-9]{6,20}$/.test(code) ? code : null;
}

// 기존 id: 더미 "1"~, MP2 Date.now() 숫자, MP3 "시각-4글자". 새 id는 뒤가 12글자라 기존 어떤 id와도 같을 수 없다.
export function newTaskId(now = Date.now()) {
  return `${now}-${randomChars(ID_CHARS, 12)}`;
}

// ---- 저장 데이터 정리 (MP2 형식 version 1 → 현재 형식 version 2) ----
export function normalizeTask(t, fallbackTime = 0) {
  return {
    id: String(t.id),
    title: String(t.title ?? ""),
    category: String(t.category ?? ""),
    done: Boolean(t.done),
    updatedAt: Number.isFinite(t.updatedAt) ? t.updatedAt : fallbackTime,
    deleted: Boolean(t.deleted),
    dirty: Boolean(t.dirty),
  };
}

export function migrateStored(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (!Array.isArray(raw.tasks) || !Array.isArray(raw.categories)) return null;
  if (raw.version !== 1 && raw.version !== STORAGE_VERSION) return null;
  return {
    tasks: raw.tasks.map((t) => normalizeTask(t)),
    categories: raw.categories,
    categoriesUpdatedAt: Number.isFinite(raw.categoriesUpdatedAt) ? raw.categoriesUpdatedAt : 0,
    categoriesDirty: Boolean(raw.categoriesDirty),
    syncCode: typeof raw.syncCode === "string" ? raw.syncCode : null,
  };
}

// ---- 화면용 ----
export const visibleOnly = (tasks) => tasks.filter((t) => !t.deleted);
export const pendingCount = (tasks, categoriesDirty) =>
  tasks.filter((t) => t.dirty).length + (categoriesDirty ? 1 : 0);

// ---- 로컬 변경 표시 ----
export function touch(task, changes, now = Date.now()) {
  // 같은 밀리초에 연속 수정해도 항상 이전보다 커지도록 보장
  const updatedAt = Math.max(now, (task.updatedAt ?? 0) + 1);
  return { ...task, ...changes, updatedAt, dirty: true };
}

// 서버로 올릴 필드만 (dirty 같은 로컬 전용 값은 제외)
export function toRemote(task) {
  return {
    title: task.title,
    category: task.category,
    done: task.done,
    deleted: task.deleted,
    updatedAt: task.updatedAt,
  };
}

// ---- 서버 → 로컬 병합 ----
// remoteDocs: [{ id, title, category, done, deleted, updatedAt }]
// 반환: 새 tasks 배열. 서버가 더 최신인 것만 가져오고, 로컬이 더 최신이면 dirty 로 남겨 다시 올린다.
export function mergeRemoteTasks(localTasks, remoteDocs) {
  const byId = new Map(localTasks.map((t) => [t.id, t]));
  let changed = false;

  for (const doc of remoteDocs) {
    const remote = normalizeTask(doc, 0);
    const local = byId.get(remote.id);

    if (!local) {
      byId.set(remote.id, { ...remote, dirty: false });
      changed = true;
    } else if (remote.updatedAt > local.updatedAt) {
      byId.set(remote.id, { ...remote, dirty: false });
      changed = true;
    } else if (remote.updatedAt === local.updatedAt && local.dirty) {
      // 같은 버전이 이미 서버에 있으면 올릴 필요 없음
      byId.set(remote.id, { ...local, dirty: false });
      changed = true;
    }
    // remote.updatedAt < local.updatedAt: 로컬이 최신 → 그대로 두고(dirty면 곧 올라감)
  }

  if (!changed) return localTasks;
  // 최신 수정 순으로 정렬해 화면 순서를 기기 간에 맞춘다
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

// 서버에 올린 뒤 dirty 해제. 올리는 동안 다시 수정된 항목(updatedAt이 달라짐)은 dirty 유지
export function markPushed(tasks, pushed) {
  const sent = new Map(pushed.map((t) => [t.id, t.updatedAt]));
  return tasks.map((t) => (sent.get(t.id) === t.updatedAt ? { ...t, dirty: false } : t));
}

// ---- 카테고리 (목록 전체를 한 덩어리로 last-write-wins) ----
export function mergeRemoteCategories(local, remote) {
  // local: { categories, updatedAt, dirty }, remote: { categories, updatedAt } | null
  if (!remote || !Array.isArray(remote.categories)) return local;
  if (remote.updatedAt > local.updatedAt) {
    return { categories: remote.categories, updatedAt: remote.updatedAt, dirty: false };
  }
  if (remote.updatedAt === local.updatedAt && local.dirty) return { ...local, dirty: false };
  return local;
}

// 서버 카테고리를 받았는데 할 일이 존재하지 않는 카테고리를 가리키면 첫 카테고리로 옮긴다(화면 안전장치).
// 서버에는 올리지 않는 화면용 보정이다.
export function ensureCategoriesExist(tasks, categories) {
  if (categories.length === 0) return tasks;
  const names = new Set(categories.map((c) => c.name));
  const fallback = categories[0].name;
  let changed = false;
  const next = tasks.map((t) => {
    if (names.has(t.category)) return t;
    changed = true;
    return { ...t, category: fallback };
  });
  return changed ? next : tasks;
}
