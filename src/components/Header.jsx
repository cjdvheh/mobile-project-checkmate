import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function Header({ onSettings }) {
  const today = new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  return (
    // 화면을 넓게 쓰려고 인사 문구는 빼고 날짜와 설정 버튼만 한 줄에 둔다
    <View style={styles.row}>
      <Text style={styles.date}>{today}</Text>
      {onSettings && (
        <Pressable onPress={onSettings} hitSlop={8} style={styles.settings} accessibilityRole="button" accessibilityLabel="설정">
          <Ionicons name="settings-outline" size={20} color="#4f534c" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  date: { fontSize: 13, fontWeight: "700", color: "#6d7169" },
  settings: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#e1e3dc",
    backgroundColor: "#fff",
  },
});
