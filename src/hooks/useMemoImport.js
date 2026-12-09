import { useState } from "react";
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { cacheDirectory, deleteAsync } from "expo-file-system/legacy";
import { recognizeImage } from "../services/ocr";
import { parseLines } from "../utils/parseLines";

// 원본 사진은 저장하지 않는다: uri는 이 state에만 두고, 검토가 끝나면(저장·취소·닫기) 캐시 파일을 지운 뒤 비운다.
// 앱 캐시 밖의 파일(갤러리 원본일 수 있음)은 지우지 않는다.
async function removeCached(uri) {
  if (!cacheDirectory || !uri.startsWith(cacheDirectory)) return;
  try {
    await deleteAsync(uri, { idempotent: true });
  } catch (e) {
    console.warn("임시 사진 삭제 실패:", e?.code ?? "unknown");
  }
}

const PICK_OPTIONS = { mediaTypes: ["images"], quality: 1, allowsEditing: false }; // 원본 그대로(축소·압축 없음)

export default function useMemoImport() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { uri, ms, error, lines }

  const open = () => {
    setPermissionDenied(false);
    setSheetOpen(true);
  };

  // 인식 중에는 닫지 않는다(끝나면 검토 화면이 뜨므로)
  const closeSheet = () => {
    if (!busy) setSheetOpen(false);
  };

  const pick = async (source) => {
    let res;
    try {
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setPermissionDenied(true);
          return;
        }
        res = await ImagePicker.launchCameraAsync(PICK_OPTIONS);
      } else {
        res = await ImagePicker.launchImageLibraryAsync(PICK_OPTIONS);
      }
    } catch (e) {
      console.warn("사진 선택 실패:", e?.code ?? "unknown");
      return;
    }
    const uri = res?.canceled ? null : res?.assets?.[0]?.uri;
    if (!uri) return; // 선택 취소: 아무것도 만들지 않음

    setBusy(true);
    const { text, ms, error } = await recognizeImage(uri);
    setBusy(false);
    setSheetOpen(false);
    const next = { uri, ms, error: Boolean(error), lines: parseLines(text) };
    // iOS는 닫히는 중인 창 위에 새 창을 띄우지 못해 잠깐 기다린다(index.jsx의 openChoice와 같은 이유)
    setTimeout(() => setResult(next), Platform.OS === "ios" ? 400 : 0);
  };

  // 검토 화면이 어떤 방식으로 끝나든 호출: 캐시 파일 삭제 → state 비우기
  const finish = async () => {
    if (result?.uri) await removeCached(result.uri);
    setResult(null);
  };

  return { sheetOpen, permissionDenied, busy, result, open, closeSheet, pick, finish };
}
