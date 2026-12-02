import AsyncStorage from "@react-native-async-storage/async-storage";
import { migrateStored, STORAGE_VERSION } from "./syncCore";

export const STORAGE_KEY = "checkmate:v1";

// 저장된 적이 없거나 내용이 깨졌으면 null. MP2(version 1) 데이터는 migrateStored가 version 2로 바꾼다.
export async function loadData() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? migrateStored(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

// 실패해도 앱이 멈추지 않게 console.warn만
export async function saveData({ tasks, categories, categoriesUpdatedAt, categoriesDirty, syncCode }) {
  try {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, tasks, categories, categoriesUpdatedAt, categoriesDirty, syncCode })
    );
  } catch (e) {
    console.warn("저장 실패", e);
  }
}
