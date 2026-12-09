import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// 기기 저장이 실패했을 때 헤더 아래에 보이는 한 줄 안내. 다음 저장이 성공하면 부모가 렌더하지 않아 사라진다.
export default function SaveErrorBanner() {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={16} color="#d66049" />
      <Text style={styles.text} numberOfLines={1}>기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14,
    backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e3dc",
  },
  text: { flex: 1, fontSize: 12, fontWeight: "700", color: "#4f534c" },
});
