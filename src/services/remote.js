import { collection, doc, getDoc, getDocs, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../config/firebase";
import { toRemote } from "../utils/syncCore";

const TIMEOUT_MS = 8000;
const BATCH_LIMIT = 500; // Firestore batch 한 번에 쓸 수 있는 최대 문서 수
const noop = () => {};

// Google → "u_"+uid, 익명 → 동기화 코드, 둘 다 없으면 null
export function ownerIdFor({ user, syncCode }) {
  if (user?.provider === "google") return `u_${user.uid}`;
  return syncCode || null;
}

const tasksRef = (ownerId) => collection(db, "lists", ownerId, "tasks");
const categoriesRef = (ownerId) => doc(db, "lists", ownerId, "meta", "categories");
// 서버 확인 전(내 쓰기가 아직 대기 중)인 문서는 빼야, 올라가지 않은 변경의 dirty가 먼저 지워지지 않는다.
const docsOf = (snap) =>
  snap.docs.filter((d) => !d.metadata.hasPendingWrites).map((d) => ({ id: d.id, ...d.data() }));

// 네트워크가 없으면 Firestore 요청이 끝나지 않으므로 8초 뒤 실패로 처리한다.
function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function subscribeTasks(ownerId, onDocs, onError) {
  if (!db || !ownerId) return noop;
  return onSnapshot(tasksRef(ownerId), (snap) => onDocs(docsOf(snap)), onError);
}

export function subscribeCategories(ownerId, onDoc, onError) {
  if (!db || !ownerId) return noop;
  // 대기 중인 내 쓰기면 null(로컬 유지)로 알린다. 수신 자체는 알려야 "연결 중"에 멈추지 않는다.
  return onSnapshot(categoriesRef(ownerId), (snap) => {
    onDoc(snap.exists() && !snap.metadata.hasPendingWrites ? snap.data() : null);
  }, onError);
}

export async function pushTasks(ownerId, tasks) {
  if (!db || !ownerId || tasks.length === 0) return;
  const commits = [];
  for (let i = 0; i < tasks.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const t of tasks.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(tasksRef(ownerId), t.id), toRemote(t)); // merge 없이 덮어쓰기
    }
    commits.push(batch.commit());
  }
  await withTimeout(Promise.all(commits));
}

export async function pushCategories(ownerId, { categories, updatedAt }) {
  if (!db || !ownerId) return;
  await withTimeout(setDoc(categoriesRef(ownerId), { categories, updatedAt }));
}

// 당겨서 새로고침용 한 번 읽기
export async function fetchOnce(ownerId) {
  if (!db || !ownerId) return { tasks: [], categories: null };
  const [taskSnap, catSnap] = await withTimeout(
    Promise.all([getDocs(tasksRef(ownerId)), getDoc(categoriesRef(ownerId))])
  );
  return { tasks: docsOf(taskSnap), categories: catSnap.exists() ? catSnap.data() : null };
}
