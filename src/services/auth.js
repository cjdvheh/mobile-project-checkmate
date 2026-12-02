import { onAuthStateChanged, signInAnonymously, signOut } from "firebase/auth";
import { auth } from "../config/firebase";

const toUser = (u) => (u ? { uid: u.uid, provider: "anonymous" } : null);

// 이미 로그인돼 있으면 그대로, 아니면 익명 로그인. Firebase 미설정·실패 시 null.
export async function signIn() {
  if (!auth) return null;
  try {
    await auth.authStateReady(); // 저장된 로그인 상태를 먼저 복원
    if (auth.currentUser) return toUser(auth.currentUser);
    const { user } = await signInAnonymously(auth);
    return toUser(user);
  } catch (e) {
    console.warn("로그인 실패:", e?.code ?? e);
    return null;
  }
}

// cb({uid, provider} | null) 를 호출하고 해제 함수를 돌려준다.
export function subscribeAuth(cb) {
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (u) => cb(toUser(u)));
}

export async function signOutUser() {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (e) {
    console.warn("로그아웃 실패:", e?.code ?? e);
  }
}
