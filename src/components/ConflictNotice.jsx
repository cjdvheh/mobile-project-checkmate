import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

const SHOWN = 3;

// 다른 기기의 더 최근 수정이 내 미전송 변경을 덮었을 때 한 번 알린다(확인 버튼 하나).
// conflicts: [{ id, title, remoteTitle, deleted }]
export default function ConflictNotice({ conflicts, visible, onClose }) {
  const shown = conflicts.slice(0, SHOWN);
  return (
    <Modal visible={visible && conflicts.length > 0} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert">
          <Text style={styles.title}>다른 기기에서 수정한 내용이 반영됐어요</Text>
          <Text style={styles.body}>
            이 기기에서 바꾼 내용보다 다른 기기의 수정이 더 최근이라, 아래 할 일은 그 내용으로 바뀌었어요.
          </Text>
          <View style={styles.list}>
            {shown.map((c) => (
              <Text key={c.id} style={styles.item} numberOfLines={2}>
                · {c.title}
                {c.deleted ? " → 삭제됨" : c.remoteTitle !== c.title ? ` → ${c.remoteTitle}` : ""}
              </Text>
            ))}
            {conflicts.length > SHOWN && <Text style={styles.more}>외 {conflicts.length - SHOWN}건</Text>}
          </View>
          <Pressable onPress={onClose} style={styles.btn} accessibilityRole="button">
            <Text style={styles.btnText}>확인</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(31,33,30,.45)" },
  card: { width: "100%", maxWidth: 400, padding: 20, borderRadius: 24, backgroundColor: "#fbfaf7" },
  title: { fontSize: 17, fontWeight: "800", color: "#171815" },
  body: { marginTop: 8, fontSize: 13, fontWeight: "600", lineHeight: 19, color: "#4f534c" },
  list: { marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e3dc" },
  item: { marginTop: 2, fontSize: 13, fontWeight: "700", color: "#20221e" },
  more: { marginTop: 4, fontSize: 12, fontWeight: "700", color: "#81867d" },
  btn: { marginTop: 16, alignItems: "center", paddingVertical: 12, borderRadius: 99, backgroundColor: "#d7e868" },
  btnText: { fontSize: 14, fontWeight: "800", color: "#171815" },
});
