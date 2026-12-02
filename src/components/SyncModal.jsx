import { useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isFirebaseConfigured } from "../config/firebase";
import { describeSync, formatCode } from "./SyncBar";

const JOIN_MESSAGES = {
  invalid: "코드 형식이 올바르지 않아요",
  offline: "온라인일 때 다른 기기의 코드에 연결할 수 있어요",
  error: "서버를 확인하지 못했어요. 잠시 후 다시 시도해 주세요",
};

// 설정 창. Alert.alert는 웹에서 뜨지 않으므로 안내는 모두 창 안의 문구로 보여준다.
export default function SyncModal({
  visible, user, syncCode, status, pending,
  onCreate, onPreview, onChoose, onLeave, onSyncNow, onClose,
}) {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState("");
  const [joinMsg, setJoinMsg] = useState(null); // { text, ok }
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const scrollRef = useRef(null);

  // 입력칸은 창 맨 아래에 있으므로, 키보드가 올라온 뒤 스크롤을 끝으로 내려 입력칸이 키보드 위에 보이게 한다
  const revealInput = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);

  const close = () => {
    setInput("");
    setJoinMsg(null);
    setLeaving(false);
    onClose();
  };

  const syncNow = async () => {
    setBusy(true);
    await onSyncNow();
    setBusy(false);
  };

  const copy = async () => {
    await Clipboard.setStringAsync(syncCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const paste = async () => {
    const text = (await Clipboard.getStringAsync()).trim();
    if (text) {
      setInput(text.slice(0, 24));
      setJoinMsg(null);
    } else {
      setJoinMsg({ text: "복사한 코드가 없어요", ok: false });
    }
  };

  const join = async () => {
    setChecking(true);
    const result = await onPreview(input);
    setChecking(false);
    if (result.status === "choose") {
      setInput("");
      setJoinMsg(null);
      onChoose(result); // 비교 창은 부모가 연다(창 두 개를 겹쳐 띄우지 않기 위해)
    } else if (result.status === "joined") {
      setInput("");
      setJoinMsg({ text: "연결했어요", ok: true });
    } else {
      setJoinMsg({ text: JOIN_MESSAGES[result.status], ok: false });
    }
  };

  const leave = (mode) => {
    onLeave(mode);
    setLeaving(false);
  };

  const { text, color } = describeSync(status, pending, syncCode);
  const failed = status === "error" || status === "offline";

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      {/* Android(edge-to-edge)는 키보드가 올라와도 화면이 줄지 않으므로 양쪽 모두 padding으로 창을 올린다 */}
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable style={styles.backdrop} onPress={close} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>설정</Text>
            <Pressable onPress={close} hitSlop={6} style={styles.iconBtn} accessibilityLabel="닫기">
              <Ionicons name="close" size={19} color="#4f534c" />
            </Pressable>
          </View>

          <ScrollView ref={scrollRef} style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.section}>동기화</Text>

            {!isFirebaseConfigured ? (
              <Text style={styles.note}>서버 설정(.env)이 없어 이 기기에만 저장돼요.</Text>
            ) : (
              <>
                <View style={styles.statusRow}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={styles.statusText}>{text}</Text>
                </View>
                {syncCode && <Text style={styles.sub}>{user ? "익명 로그인됨" : "로그인 전 (온라인이 되면 자동 로그인)"}</Text>}

                {failed && syncCode && (
                  <View style={styles.failBox}>
                    <Text style={styles.failTitle}>{status === "offline" ? "오프라인 상태예요" : "동기화에 실패했어요"}</Text>
                    <Text style={styles.failBody}>
                      {status === "offline"
                        ? "인터넷에 연결되면 자동으로 동기화돼요."
                        : "변경사항을 서버에 저장하지 못했어요. 연결이 복구되면 자동으로 다시 시도해요."}
                    </Text>
                    {pending > 0 && <Text style={styles.failCount}>미동기화 항목 · 로컬 변경 {pending}건 대기 중</Text>}
                    <Text style={styles.failSafe}>작성한 내용은 기기에 안전하게 보관되어 있으니 안심하세요.</Text>
                    <View style={styles.buttons}>
                      <Pressable onPress={close} style={[styles.btn, styles.grayBtn]}>
                        <Text style={styles.grayText}>오프라인으로 계속하기</Text>
                      </Pressable>
                      {status === "error" && (
                        <Pressable onPress={syncNow} disabled={busy} style={[styles.btn, styles.mainBtn, busy && styles.dim]}>
                          <Text style={styles.mainText}>{busy ? "시도 중..." : "지금 다시 시도"}</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                {syncCode ? (
                  <>
                    <View style={styles.codeBox}>
                      <Text style={styles.codeLabel}>동기화 코드</Text>
                      <View style={styles.codeRow}>
                        <Text style={styles.code} selectable>{formatCode(syncCode)}</Text>
                        <Pressable onPress={copy} style={styles.copyBtn} accessibilityLabel="동기화 코드 복사">
                          <Ionicons name={copied ? "checkmark" : "copy-outline"} size={15} color="#171815" />
                          <Text style={styles.copyText}>{copied ? "복사했어요" : "복사"}</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.codeHint}>다른 기기에서 이 코드를 입력하면 같은 목록을 볼 수 있어요.</Text>
                    </View>

                    {leaving ? (
                      <View style={styles.confirm}>
                        <Text style={styles.confirmTitle}>연결을 끊을 때 이 기기의 할 일을 어떻게 할까요?</Text>
                        {pending > 0 && (
                          <Text style={styles.warn}>⚠ 아직 서버에 올라가지 않은 변경 {pending}건이 있어요. 삭제하면 이 변경은 사라져요.</Text>
                        )}
                        {pending > 0 && status !== "offline" && (
                          <Pressable onPress={syncNow} disabled={busy} style={[styles.btn, styles.mainBtn, styles.wide, busy && styles.dim]}>
                            <Text style={styles.mainText}>{busy ? "동기화 중..." : "먼저 동기화하기"}</Text>
                          </Pressable>
                        )}
                        <Pressable onPress={() => leave("keep")} style={[styles.btn, styles.grayBtn, styles.wide]}>
                          <Text style={styles.grayText}>보존하고 끊기 · 이 기기에서 계속 볼 수 있어요</Text>
                        </Pressable>
                        <Pressable onPress={() => leave("clear")} style={[styles.btn, styles.delBtn, styles.wide]}>
                          <Text style={styles.delText}>삭제하고 끊기 · 서버 데이터는 남아요</Text>
                        </Pressable>
                        <Pressable onPress={() => setLeaving(false)} style={styles.cancel}>
                          <Text style={styles.cancelText}>취소</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.buttons}>
                        <Pressable onPress={() => setLeaving(true)} style={[styles.btn, styles.grayBtn]}>
                          <Text style={styles.grayText}>연결 끊기</Text>
                        </Pressable>
                        <Pressable onPress={syncNow} disabled={busy} style={[styles.btn, styles.mainBtn, busy && styles.dim]}>
                          <Text style={styles.mainText}>{busy ? "맞추는 중..." : "지금 동기화"}</Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                ) : (
                  <Pressable onPress={onCreate} style={[styles.btn, styles.mainBtn, styles.wide]}>
                    <Text style={styles.mainText}>새 동기화 코드 만들기</Text>
                  </Pressable>
                )}

                {!leaving && (
                  <>
                    <Text style={styles.or}>{syncCode ? "다른 기기의 코드로 바꾸기" : "또는 다른 기기의 코드 입력"}</Text>
                    <View style={styles.joinRow}>
                      <TextInput
                        value={input}
                        onChangeText={(v) => {
                          setInput(v.slice(0, 24));
                          setJoinMsg(null);
                        }}
                        onSubmitEditing={join}
                        onFocus={revealInput}
                        placeholder="예: K7M2-QX9R"
                        placeholderTextColor="#81867d"
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="done"
                        style={styles.input}
                      />
                      <Pressable onPress={paste} style={styles.pasteBtn} accessibilityLabel="붙여넣기">
                        <Text style={styles.pasteText}>붙여넣기</Text>
                      </Pressable>
                      <Pressable
                        onPress={join}
                        disabled={!input.trim() || checking}
                        style={[styles.joinBtn, (!input.trim() || checking) && styles.dim]}
                      >
                        <Text style={styles.joinText}>{checking ? "확인 중" : "연결"}</Text>
                      </Pressable>
                    </View>
                    {joinMsg && <Text style={[styles.msg, joinMsg.ok && styles.msgOk]}>{joinMsg.text}</Text>}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(31,33,30,.4)" },
  sheet: { maxHeight: "88%", backgroundColor: "#fbfaf7", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 18 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 20, fontWeight: "800", color: "#171815" },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  scroll: { flexGrow: 0 },
  section: { marginTop: 10, fontSize: 13, fontWeight: "800", color: "#6d7169" },
  note: { marginTop: 10, marginBottom: 8, fontSize: 14, fontWeight: "600", color: "#4f534c" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { flex: 1, fontSize: 13, fontWeight: "700", color: "#20221e" },
  sub: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#81867d" },
  failBox: { marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: "#fdf1ee", borderWidth: 1, borderColor: "#f3d3cb" },
  failTitle: { fontSize: 14, fontWeight: "800", color: "#b9472f" },
  failBody: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#5c4a45" },
  failCount: { marginTop: 8, fontSize: 13, fontWeight: "800", color: "#20221e" },
  failSafe: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#6d7169" },
  codeBox: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: "#171815" },
  codeLabel: { fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,.65)" },
  codeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  code: { fontSize: 26, fontWeight: "800", letterSpacing: 2, color: "#d7e868" },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: "#d7e868" },
  copyText: { fontSize: 12, fontWeight: "800", color: "#171815" },
  codeHint: { marginTop: 8, fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,.65)" },
  buttons: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, alignItems: "center", paddingVertical: 12, paddingHorizontal: 10, borderRadius: 99 },
  wide: { flex: 0, marginTop: 10 },
  dim: { opacity: 0.5 },
  grayBtn: { backgroundColor: "#eeeee9" },
  grayText: { fontSize: 13, fontWeight: "700", color: "#555951" },
  mainBtn: { backgroundColor: "#d7e868" },
  mainText: { fontSize: 14, fontWeight: "800", color: "#171815" },
  delBtn: { backgroundColor: "#d66049" },
  delText: { fontSize: 13, fontWeight: "800", color: "#fff" },
  confirm: { marginTop: 14, padding: 14, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e3dc" },
  confirmTitle: { fontSize: 14, fontWeight: "800", color: "#20221e" },
  warn: { marginTop: 8, fontSize: 12, fontWeight: "700", color: "#b9472f" },
  cancel: { alignItems: "center", paddingVertical: 10, marginTop: 4 },
  cancelText: { fontSize: 13, fontWeight: "700", color: "#6d7169" },
  or: { marginTop: 18, fontSize: 12, fontWeight: "700", color: "#6d7169" },
  joinRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ccd0c7",
    backgroundColor: "#fff",
    fontSize: 14,
    fontWeight: "700",
    color: "#20221e",
  },
  pasteBtn: { justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: "#eeeee9" },
  pasteText: { fontSize: 13, fontWeight: "700", color: "#555951" },
  joinBtn: { justifyContent: "center", paddingHorizontal: 16, borderRadius: 18, backgroundColor: "#171815" },
  joinText: { fontSize: 14, fontWeight: "800", color: "#fff" },
  msg: { marginTop: 8, marginBottom: 4, fontSize: 12, fontWeight: "700", color: "#d66049" },
  msgOk: { color: "#36a887" },
});
