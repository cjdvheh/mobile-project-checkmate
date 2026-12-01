// 이 기기 목록과 서버(동기화 코드) 목록 비교 — 코드 연결 전에 "합치기 / 바꾸기"를 고르기 쉽게 요약한다.
// 순수 함수라 node로 바로 테스트할 수 있다. (Node ESM에서도 읽히도록 확장자 .js를 붙여 import)
import { mergeRemoteTasks, normalizeTask, visibleOnly } from "./syncCore.js";

const sameContent = (a, b) => a.title === b.title && a.category === b.category && a.done === b.done;
const titleKey = (t) => t.title.trim().toLowerCase();
const byRecent = (a, b) => b.updatedAt - a.updatedAt;

// localTasks: 이 기기 전체(삭제 표시 포함), remoteTasks: fetchOnce 결과 문서 배열
// localCategories / remoteCategories: [{name, color}] (서버 카테고리가 없으면 null)
export function compareLists({ localTasks, remoteTasks, localCategories, remoteCategories }) {
  const remoteAll = remoteTasks.map((d) => normalizeTask(d, 0));
  const local = visibleOnly(localTasks);
  const remote = visibleOnly(remoteAll);
  const remoteById = new Map(remote.map((t) => [t.id, t]));
  const localIds = new Set(local.map((t) => t.id));

  const onlyLocal = [];
  const different = [];
  let sameCount = 0;
  for (const l of local) {
    const r = remoteById.get(l.id);
    if (!r) onlyLocal.push(l);
    else if (sameContent(l, r)) sameCount += 1;
    else {
      const newer = r.updatedAt > l.updatedAt ? "remote" : r.updatedAt < l.updatedAt ? "local" : "same";
      different.push({ id: l.id, local: l, remote: r, newer });
    }
  }
  const onlyRemote = remote.filter((r) => !localIds.has(r.id));

  // id는 다르지만 제목이 같은 할 일(다른 기기에서 각각 만든 같은 할 일) → 합치면 중복될 수 있음
  const remoteTitles = new Set(onlyRemote.map(titleKey));
  const duplicateTitles = [...new Set(onlyLocal.filter((t) => remoteTitles.has(titleKey(t))).map((t) => t.title.trim()))];

  const localCatNames = new Set(localCategories.map((c) => c.name));
  const remoteCatNames = new Set((remoteCategories ?? []).map((c) => c.name));
  const onlyLocalCategories = [...localCatNames].filter((n) => !remoteCatNames.has(n));
  const onlyRemoteCategories = [...remoteCatNames].filter((n) => !localCatNames.has(n));

  return {
    localCount: local.length,
    remoteCount: remote.length,
    onlyLocal: onlyLocal.sort(byRecent),
    onlyRemote: onlyRemote.sort(byRecent),
    different: different.sort((a, b) => Math.max(b.local.updatedAt, b.remote.updatedAt) - Math.max(a.local.updatedAt, a.remote.updatedAt)),
    sameCount,
    duplicateTitles,
    onlyLocalCategories,
    onlyRemoteCategories,
    // 실제 병합과 같은 함수로 계산해 미리보기와 결과가 어긋나지 않게 한다
    mergeCount: visibleOnly(mergeRemoteTasks(localTasks, remoteAll)).length,
    replaceCount: remote.length,
    hasDifference:
      onlyLocal.length > 0 || onlyRemote.length > 0 || different.length > 0 ||
      onlyLocalCategories.length > 0 || onlyRemoteCategories.length > 0,
  };
}
