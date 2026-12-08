import NetInfo from "@react-native-community/netinfo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isFirebaseConfigured } from "../config/firebase";
import { CATEGORY_COLORS, INITIAL_CATEGORIES, INITIAL_TASKS } from "../constants/tasks";
import { signIn } from "../services/auth";
import {
  fetchOnce, ownerIdFor, pushCategories, pushTasks, subscribeCategories, subscribeTasks,
} from "../services/remote";
import { compareLists } from "../utils/compareData";
import { loadData, saveData } from "../utils/storage";
import { countChars } from "../utils/text";
import {
  ensureCategoriesExist, generateSyncCode, markPushed, mergeRemoteCategories, mergeRemoteTasks,
  newTaskId, normalizeSyncCode, normalizeTask, pendingCount, touch, visibleOnly,
} from "../utils/syncCore";

// 더미 데이터: id는 문자열, updatedAt 0 (어느 기기의 실제 수정보다도 오래된 값)
const DUMMY_TASKS = INITIAL_TASKS.map((t) => normalizeTask(t));
const nextTime = (prev) => Math.max(Date.now(), prev + 1);
// 올릴 내용이 같은지 비교하는 표시(실패한 내용을 곧바로 다시 올리지 않기 위해)
const signatureOf = (tasks, cats) =>
  tasks.map((t) => `${t.id}:${t.updatedAt}`).join(",") + (cats ? `|c${cats.updatedAt}` : "");

export default function useTodos() {
  const [loaded, setLoaded] = useState(false);
  const [allTasks, setAllTasks] = useState(DUMMY_TASKS); // 삭제 표시(deleted)까지 포함한 전체
  const [cats, setCats] = useState({ categories: INITIAL_CATEGORIES, updatedAt: 0, dirty: false });
  const [syncCode, setSyncCode] = useState(null);
  const [filter, setFilter] = useState("전체");
  const [category, setCategory] = useState("전체");

  // ---- 동기화 상태 ----
  const [online, setOnline] = useState(false);
  const [user, setUser] = useState(null);
  const [tasksReady, setTasksReady] = useState(false); // 서버 할 일 첫 수신 여부
  const [catsReady, setCatsReady] = useState(false);   // 서버 카테고리 첫 수신 여부
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState(false);
  const [saveError, setSaveError] = useState(false); // 기기 저장(AsyncStorage) 실패 여부
  const [conflicts, setConflicts] = useState([]); // 다른 기기 변경이 내 미전송 변경을 덮은 항목
  const failedSig = useRef(null);
  const suppressConflicts = useRef(false); // 사용자가 직접 고른 연결 직후 첫 병합은 알리지 않음
  // 비동기 콜백(실시간 수신, 코드 미리보기)에서 최신 값을 읽기 위한 참조
  const latest = useRef({ allTasks, cats });
  latest.current = { allTasks, cats };

  // 서버 할 일 병합. 병합 전에 "내 미전송(dirty) 변경이 더 최근 서버 값에 덮이는" 항목을 찾아 알린다.
  const applyRemoteTasks = (docs) => {
    if (suppressConflicts.current) {
      suppressConflicts.current = false;
    } else {
      const mine = new Map(latest.current.allTasks.map((t) => [t.id, t]));
      const lost = [];
      for (const d of docs) {
        const l = mine.get(String(d.id));
        if (l?.dirty && d.updatedAt > l.updatedAt) {
          lost.push({ id: l.id, title: l.title, remoteTitle: d.title, deleted: Boolean(d.deleted) });
        }
      }
      if (lost.length) setConflicts((cur) => [...cur.filter((c) => !lost.some((x) => x.id === c.id)), ...lost]);
    }
    setAllTasks((cur) => mergeRemoteTasks(cur, docs));
  };

  // 저장된 게 없을 때(null)만 더미 데이터를 쓰고, 빈 목록([])은 그대로 둔다
  useEffect(() => {
    loadData().then((data) => {
      if (data) {
        setAllTasks(data.tasks);
        setCats({ categories: data.categories, updatedAt: data.categoriesUpdatedAt, dirty: data.categoriesDirty });
        setSyncCode(data.syncCode);
      }
      setLoaded(true);
    });
  }, []);

  // 불러오기 전에 저장하면 더미 데이터가 저장된 데이터를 덮어쓴다
  useEffect(() => {
    if (!loaded) return;
    saveData({
      tasks: allTasks, categories: cats.categories, categoriesUpdatedAt: cats.updatedAt,
      categoriesDirty: cats.dirty, syncCode,
    }).then((ok) => setSaveError(!ok));
  }, [loaded, allTasks, cats, syncCode]);

  // a) 온라인 여부 추적. 다시 온라인이 되면 실패했던 업로드도 재시도하도록 실패 표시를 지운다.
  useEffect(
    () =>
      NetInfo.addEventListener((s) => {
        const next = Boolean(s.isConnected) && s.isInternetReachable !== false;
        if (next) failedSig.current = null;
        setOnline(next);
      }),
    []
  );

  // b) 온라인이고 Firebase 설정이 있으면 로그인(익명)
  useEffect(() => {
    if (!loaded || !online || !isFirebaseConfigured || user) return undefined;
    let alive = true;
    signIn().then((u) => {
      if (!alive) return;
      if (u) setUser(u);
      else setError(true);
    });
    return () => {
      alive = false;
    };
  }, [loaded, online, user]);

  const ownerId = loaded && online && user ? ownerIdFor({ user, syncCode }) : null;

  // c) 서버 변경 실시간 수신 → 병합 (오프라인이 되면 ownerId가 null이 되어 구독 해제)
  useEffect(() => {
    setTasksReady(false);
    setCatsReady(false);
    if (!ownerId) return undefined;
    const onError = (e) => {
      console.warn("동기화 수신 실패:", e?.code ?? e);
      setError(true);
    };
    const offTasks = subscribeTasks(ownerId, (docs) => {
      applyRemoteTasks(docs);
      setTasksReady(true);
    }, onError);
    const offCats = subscribeCategories(ownerId, (remote) => {
      setCats((cur) => mergeRemoteCategories(cur, remote));
      setCatsReady(true);
    }, onError);
    return () => {
      offTasks();
      offCats();
    };
  }, [ownerId]);

  // d) 올릴 것(dirty)이 있으면 올림. 서버 값을 먼저 받아 병합한 뒤에만 올려서 더 최신인 서버 값을 덮어쓰지 않는다.
  const dirtyTasks = useMemo(() => allTasks.filter((t) => t.dirty), [allTasks]);
  useEffect(() => {
    if (!ownerId || !tasksReady || !catsReady || pushing) return;
    const sendCats = cats.dirty ? cats : null;
    if (dirtyTasks.length === 0 && !sendCats) return;
    const sig = signatureOf(dirtyTasks, sendCats);
    if (sig === failedSig.current) return; // 같은 내용은 다음 변경·온라인 복귀·새로고침 때 재시도

    const sendTasks = dirtyTasks;
    setPushing(true);
    Promise.all([
      sendTasks.length ? pushTasks(ownerId, sendTasks) : null,
      sendCats ? pushCategories(ownerId, sendCats) : null,
    ])
      .then(() => {
        if (sendTasks.length) setAllTasks((cur) => markPushed(cur, sendTasks));
        if (sendCats) setCats((cur) => (cur.updatedAt === sendCats.updatedAt ? { ...cur, dirty: false } : cur));
        failedSig.current = null;
        setError(false);
      })
      .catch((e) => {
        console.warn("동기화 업로드 실패:", e?.message ?? e);
        failedSig.current = sig;
        setError(true);
      })
      .finally(() => setPushing(false));
  }, [ownerId, tasksReady, catsReady, pushing, dirtyTasks, cats, error]);

  // f) 코드 연결. merge: 기존 로컬 항목을 모두 dirty로 표시해 그 목록에 합쳐 올린다.
  //    replace: 로컬을 버리고 미리 읽어 둔 서버 목록(remote)으로 바꾼다.
  const connect = (code, mode = "merge", remote = null) => {
    if (mode === "replace" && remote) {
      setAllTasks(mergeRemoteTasks([], remote.tasks));
      setCats((cur) =>
        remote.categories
          ? { categories: remote.categories.categories, updatedAt: remote.categories.updatedAt, dirty: false }
          : { ...cur, dirty: true }
      );
      setCategory("전체");
    } else {
      setAllTasks((cur) => cur.map((t) => ({ ...t, dirty: true })));
      setCats((cur) => ({ ...cur, dirty: true }));
    }
    suppressConflicts.current = true;
    failedSig.current = null;
    setError(false);
    setSyncCode(code);
  };

  // 새 코드는 서버에 데이터가 없으므로 비교 없이 이 기기 목록을 올린다.
  const createSyncCode = () => {
    const code = generateSyncCode();
    connect(code);
    return code;
  };

  // 다른 기기 코드 연결 전 미리보기. 반환 status:
  //   "invalid" 형식 오류 · "offline" 오프라인 · "error" 서버 확인 실패
  //   "joined" 비교할 필요가 없어 바로 연결함 · "choose" 차이가 있어 선택 필요({ code, diff, remote } 포함)
  const previewSyncCode = async (input) => {
    const code = normalizeSyncCode(input);
    if (!code) return { status: "invalid" };
    if (code === syncCode) return { status: "joined" };
    if (visibleOnly(latest.current.allTasks).length === 0) {
      connect(code);
      return { status: "joined" };
    }
    if (!online || !isFirebaseConfigured) return { status: "offline" };
    const u = user ?? (await signIn());
    if (!u) return { status: "error" };
    if (!user) setUser(u);
    try {
      const remote = await fetchOnce(code);
      const diff = compareLists({
        localTasks: latest.current.allTasks,
        remoteTasks: remote.tasks,
        localCategories: latest.current.cats.categories,
        remoteCategories: remote.categories?.categories ?? null,
      });
      if (!diff.hasDifference) {
        connect(code);
        return { status: "joined" };
      }
      return { status: "choose", code, diff, remote };
    } catch (e) {
      console.warn("코드 확인 실패:", e?.message ?? e);
      return { status: "error" };
    }
  };

  // mode: "merge"(합치기) | "replace"(그 코드 목록으로 바꾸기, previewSyncCode의 remote 필요). 형식이 틀리면 false
  const joinSyncCode = (input, mode = "merge", remote = null) => {
    const code = normalizeSyncCode(input);
    if (!code) return false;
    connect(code, mode, remote);
    return true;
  };

  // mode: "keep"(이 기기 할 일 보존) | "clear"(이 기기 할 일 삭제, 서버 데이터는 그대로)
  const leaveSync = (mode = "keep") => {
    if (mode === "clear") {
      setAllTasks([]);
      setCats({ categories: INITIAL_CATEGORIES, updatedAt: 0, dirty: false });
      setCategory("전체");
    }
    setSyncCode(null);
    setError(false);
    setConflicts([]);
  };

  const clearConflicts = () => setConflicts([]);

  // g) 지금 맞추기(당겨서 새로고침): 한 번 읽어 병합한 뒤, 실패했던 업로드도 다시 시도
  const syncNow = useCallback(async () => {
    if (!ownerId) return;
    try {
      const remote = await fetchOnce(ownerId);
      applyRemoteTasks(remote.tasks);
      setCats((cur) => mergeRemoteCategories(cur, remote.categories));
      failedSig.current = null;
      setError(false);
    } catch (e) {
      console.warn("새로고침 실패:", e?.message ?? e);
      setError(true);
    }
  }, [ownerId]);

  // ---- 화면용 값 ----
  const categories = cats.categories;
  const tasks = useMemo(() => ensureCategoriesExist(visibleOnly(allTasks), categories), [allTasks, categories]);
  const visible = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (category === "전체" || t.category === category) &&
          (filter === "전체" || (filter === "완료" ? t.done : !t.done))
      ),
    [tasks, filter, category]
  );

  const pending = syncCode ? pendingCount(allTasks, cats.dirty) : 0;
  let syncStatus;
  if (!isFirebaseConfigured || !syncCode) syncStatus = "local";
  else if (!online) syncStatus = "offline";
  else if (error) syncStatus = "error";
  else if (!user || !tasksReady || !catsReady) syncStatus = "connecting";
  else if (pushing || pending > 0) syncStatus = "syncing";
  else syncStatus = "synced";

  // ---- 할 일 (모든 변경은 touch로 updatedAt 갱신 + dirty) ----
  const updateTask = (id, changes) =>
    setAllTasks((cur) => cur.map((t) => (t.id === id ? touch(t, changes) : t)));

  // 빈 값이거나 100자를 넘으면 추가하지 않고 false
  const addTask = (title, cat) => {
    const text = title.trim();
    if (!text || countChars(text) > 100) return false;
    setAllTasks((cur) => [
      touch({ id: newTaskId(), title: text, category: cat, done: false, deleted: false, updatedAt: 0 }, {}),
      ...cur,
    ]);
    return true;
  };

  const toggleTask = (id) =>
    setAllTasks((cur) => cur.map((t) => (t.id === id ? touch(t, { done: !t.done }) : t)));

  // 실제로 지우지 않고 삭제 표시(tombstone)를 남겨 다른 기기에도 전파한다
  const removeTask = (id) => updateTask(id, { deleted: true });

  const editTask = (id, { title, category: cat }) => {
    const text = title.trim();
    if (!text || countChars(text) > 100) return false;
    updateTask(id, { title: text, category: cat });
    return true;
  };

  // ---- 카테고리 (성공하면 true 반환). 바뀌면 categoriesUpdatedAt 갱신 + dirty ----
  const changeCategories = (fn) =>
    setCats((cur) => {
      const next = fn(cur.categories);
      return next === cur.categories ? cur : { categories: next, updatedAt: nextTime(cur.updatedAt), dirty: true };
    });

  const retagTasks = (from, to) =>
    setAllTasks((cur) => cur.map((t) => (t.category === from ? touch(t, { category: to }) : t)));

  const addCategory = (name) => {
    const n = name.trim();
    if (!n || categories.some((c) => c.name === n)) return false;
    changeCategories((cur) => [...cur, { name: n, color: CATEGORY_COLORS[cur.length % CATEGORY_COLORS.length] }]);
    return true;
  };

  const renameCategory = (oldName, newName) => {
    const n = newName.trim();
    if (!n || n === oldName || categories.some((c) => c.name === n)) return false;
    changeCategories((cur) => cur.map((c) => (c.name === oldName ? { ...c, name: n } : c)));
    retagTasks(oldName, n);
    setCategory((cur) => (cur === oldName ? n : cur));
    return true;
  };

  const deleteCategory = (name) => {
    if (categories.length <= 1) return;
    const fallback = categories.find((c) => c.name !== name).name;
    changeCategories((cur) => cur.filter((c) => c.name !== name));
    retagTasks(name, fallback);
    setCategory((cur) => (cur === name ? "전체" : cur));
  };

  const moveCategory = (name, dir) =>
    changeCategories((cur) => {
      const i = cur.findIndex((c) => c.name === name);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cur.length) return cur;
      const next = [...cur];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return {
    loaded,
    tasks, categories, visible,
    filter, setFilter, category, setCategory,
    addTask, toggleTask, removeTask,
    editTask,
    addCategory, renameCategory, deleteCategory, moveCategory,
    syncStatus, pending, syncCode, user,
    createSyncCode, previewSyncCode, joinSyncCode, leaveSync, syncNow,
    conflicts, clearConflicts,
    saveError,
  };
}
