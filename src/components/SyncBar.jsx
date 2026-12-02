import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// K7M2QX9R → K7M2-QX9R (읽기 쉽게 4글자마다 하이픈)
export const formatCode = (code) => (code ? code.replace(/(.{4})(?=.)/g, "$1-") : "");

const LOOK = {
  local: { color: "#9a9e95", label: () => "이 기기에만 저장 중 (눌러서 동기화 켜기)" },
  connecting: { color: "#e0a63a", label: () => "연결 중..." },
  synced: { color: "#36a887", label: (code) => `동기화됨 · 코드 ${formatCode(code)}` },
  syncing: { color: "#7e75ef", label: () => "올리는 중..." },
  offline: { color: "#81867d", label: () => "오프라인" },
  error: { color: "#d66049", label: () => "동기화 실패" },
};

// 예: "동기화 실패 · 3건 대기" + 보조 문구 "연결되면 자동으로 동기화돼요"
export function describeSync(status, pending, syncCode) {
  const look = LOOK[status] ?? LOOK.local;
  let text = look.label(syncCode);
  if (pending > 0) text += ` · ${pending}건 대기`;
  let sub = null;
  if (status === "offline") sub = "연결되면 자동으로 동기화돼요";
  if (status === "error") sub = "눌러서 다시 시도 · 연결되면 자동으로 동기화돼요";
  return { text, sub, color: look.color };
}

export default function SyncBar({ status, pending, syncCode, onPress }) {
  const { text, sub, color } = describeSync(status, pending, syncCode);
  return (
    <Pressable onPress={onPress} style={styles.bar} accessibilityRole="button" accessibilityLabel={`동기화 상태: ${text}`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.texts}>
        <Text style={[styles.text, status === "error" && { color }]} numberOfLines={1}>
          {text}
        </Text>
        {sub && <Text style={styles.sub} numberOfLines={1}>{sub}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={14} color="#81867d" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e1e3dc",
    backgroundColor: "#fff",
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  texts: { flex: 1 },
  text: { fontSize: 12, fontWeight: "700", color: "#4f534c" },
  sub: { marginTop: 1, fontSize: 11, fontWeight: "600", color: "#81867d" },
});
