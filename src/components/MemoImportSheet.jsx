import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// "메모 가져오기" 하단 시트: 카메라 촬영 / 앨범 선택. 카메라 권한이 거부되면 안내와 설정 열기 버튼을 보여 준다.
export default function MemoImportSheet({ visible, busy, permissionDenied, onPick, onClose }) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.head}>
          <Text style={styles.title}>메모 가져오기</Text>
          <Pressable onPress={onClose} disabled={busy} hitSlop={6} style={styles.iconBtn} accessibilityLabel="닫기">
            <Ionicons name="close" size={19} color="#4f534c" />
          </Pressable>
        </View>
        <Text style={styles.desc}>
          종이 메모 사진에서 글자를 읽어 할 일 후보로 보여 드려요. 인식은 기기 안에서만 하고, 사진은 끝나면 바로 지워요.
        </Text>

        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color="#171815" />
            <Text style={styles.busyText}>글자를 읽는 중이에요...</Text>
          </View>
        ) : (
          <>
            {permissionDenied && (
              <View style={styles.notice} accessibilityRole="alert">
                <Text style={styles.noticeText}>카메라 권한이 필요해요. 설정에서 허용하거나 앨범에서 선택해 주세요</Text>
                <Pressable onPress={() => Linking.openSettings()} style={styles.settingsBtn} accessibilityRole="button">
                  <Text style={styles.settingsText}>설정 열기</Text>
                </Pressable>
              </View>
            )}
            <Pressable onPress={() => onPick("camera")} style={styles.option} accessibilityRole="button">
              <Ionicons name="camera-outline" size={20} color="#171815" />
              <Text style={styles.optionText}>카메라로 촬영</Text>
            </Pressable>
            <Pressable onPress={() => onPick("library")} style={styles.option} accessibilityRole="button">
              <Ionicons name="images-outline" size={20} color="#171815" />
              <Text style={styles.optionText}>앨범에서 선택</Text>
            </Pressable>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(31,33,30,.4)" },
  sheet: { backgroundColor: "#fbfaf7", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 18 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 20, fontWeight: "800", color: "#171815" },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  desc: { marginTop: 6, marginBottom: 6, fontSize: 13, fontWeight: "600", lineHeight: 19, color: "#4f534c" },
  option: {
    flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, paddingHorizontal: 16, paddingVertical: 14,
    borderRadius: 18, borderWidth: 1, borderColor: "#ccd0c7", backgroundColor: "#fff",
  },
  optionText: { fontSize: 15, fontWeight: "700", color: "#20221e" },
  notice: { marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e3dc" },
  noticeText: { fontSize: 13, fontWeight: "700", lineHeight: 19, color: "#d66049" },
  settingsBtn: { alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: "#d7e868" },
  settingsText: { fontSize: 13, fontWeight: "800", color: "#171815" },
  busy: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 28, justifyContent: "center" },
  busyText: { fontSize: 14, fontWeight: "700", color: "#4f534c" },
});
