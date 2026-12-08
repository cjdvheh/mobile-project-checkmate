import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CategoryChip from "./CategoryChip";
import { clampTitle } from "../utils/text";

// key로 사진마다 새로 만들어 후보 목록이 그 결과로 초기화되게 함
function Review({ result, categories, onSave, onClose }) {
  const [rows, setRows] = useState(() => result.lines.map((text, i) => ({ key: i, text, checked: true })));
  const [picked, setPicked] = useState(categories[0]?.name);
  const category = categories.some((c) => c.name === picked) ? picked : categories[0]?.name;

  const update = (key, changes) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const remove = (key) => setRows((cur) => cur.filter((r) => r.key !== key));
  const chosen = rows.filter((r) => r.checked && r.text.trim()).map((r) => r.text.trim());
  const canSave = chosen.length > 0 && Boolean(category);

  let message = null;
  if (result.error) message = "글자를 인식하지 못했어요. 사진을 다시 찍거나 다른 사진을 선택해 주세요.";
  else if (result.lines.length === 0) message = "인식된 글자가 없어요. 다른 사진으로 다시 시도해 주세요";

  return (
    <>
      <Text style={styles.meta}>인식 시간 {result.ms.toLocaleString()}ms · 기기 안에서 처리</Text>
      {message ? (
        <Text style={[styles.message, result.error && styles.errorText]} accessibilityRole="alert">
          {message}
        </Text>
      ) : (
        <>
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {rows.map((r) => (
              <View key={r.key} style={styles.row}>
                <Pressable
                  onPress={() => update(r.key, { checked: !r.checked })}
                  hitSlop={6}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: r.checked }}
                  accessibilityLabel={r.text}
                >
                  <Ionicons name={r.checked ? "checkbox" : "square-outline"} size={22} color={r.checked ? "#171815" : "#9a9e95"} />
                </Pressable>
                <TextInput
                  value={r.text}
                  onChangeText={(v) => update(r.key, { text: clampTitle(v) })}
                  style={[styles.input, !r.checked && styles.unchecked]}
                  multiline
                />
                <Pressable onPress={() => remove(r.key)} hitSlop={6} accessibilityRole="button" accessibilityLabel="이 줄 삭제">
                  <Ionicons name="trash-outline" size={18} color="#81867d" />
                </Pressable>
              </View>
            ))}
            {rows.length === 0 && <Text style={styles.message}>남은 후보가 없어요.</Text>}
          </ScrollView>
          <View style={styles.chips}>
            {categories.map((c) => (
              <CategoryChip key={c.name} label={c.name} color={c.color} selected={category === c.name} onPress={() => setPicked(c.name)} />
            ))}
          </View>
        </>
      )}
      <View style={styles.buttons}>
        <Pressable onPress={onClose} style={[styles.btn, styles.cancelBtn]} accessibilityRole="button">
          <Text style={styles.cancelText}>취소</Text>
        </Pressable>
        <Pressable
          onPress={() => onSave(chosen, category)}
          disabled={!canSave}
          style={[styles.btn, styles.saveBtn, !canSave && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{chosen.length}개 추가</Text>
        </Pressable>
      </View>
    </>
  );
}

// 검토 화면. 저장·취소·바깥 누름·뒤로가기 모두 onSave/onClose로 끝나고, 부모가 임시 사진을 지운다.
export default function OcrReviewModal({ result, categories, onSave, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!result} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>메모에서 가져오기</Text>
            <Pressable onPress={onClose} hitSlop={6} style={styles.iconBtn} accessibilityLabel="닫기">
              <Ionicons name="close" size={19} color="#4f534c" />
            </Pressable>
          </View>
          {result && <Review key={result.uri} result={result} categories={categories} onSave={onSave} onClose={onClose} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(31,33,30,.4)" },
  sheet: { maxHeight: "85%", backgroundColor: "#fbfaf7", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 18 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 20, fontWeight: "800", color: "#171815" },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  meta: { marginTop: 4, fontSize: 12, fontWeight: "700", color: "#81867d" },
  message: { marginTop: 16, marginBottom: 4, fontSize: 14, fontWeight: "700", lineHeight: 20, color: "#4f534c" },
  errorText: { color: "#d66049" },
  list: { marginTop: 12, flexGrow: 0 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 16, borderWidth: 1, borderColor: "#e1e3dc", backgroundColor: "#fff",
  },
  input: { flex: 1, paddingVertical: 6, fontSize: 14, fontWeight: "700", color: "#20221e" },
  unchecked: { color: "#9a9e95" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 12 },
  buttons: { flexDirection: "row", gap: 8, marginTop: 18 },
  btn: { flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 99 },
  cancelBtn: { backgroundColor: "#eeeee9" },
  cancelText: { fontSize: 14, fontWeight: "700", color: "#555951" },
  saveBtn: { backgroundColor: "#d7e868" },
  saveText: { fontSize: 14, fontWeight: "800", color: "#171815" },
  disabled: { opacity: 0.4 },
});
