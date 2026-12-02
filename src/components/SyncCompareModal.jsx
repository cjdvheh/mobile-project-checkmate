import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatCode } from "./SyncBar";

const PREVIEW = 3;      // 요약에 보여줄 제목 수
const DETAIL_MAX = 200; // 자세히 보기에서 한 번에 보여줄 최대 수

const doneText = (d) => (d ? "완료" : "미완료");

function diffText({ local, remote, newer }) {
  const parts = [];
  if (local.title !== remote.title) parts.push(`제목: ${local.title} → ${remote.title}`);
  if (local.category !== remote.category) parts.push(`카테고리: ${local.category} → ${remote.category}`);
  if (local.done !== remote.done) parts.push(`이 기기 ${doneText(local.done)} / 코드 ${doneText(remote.done)}`);
  const who = newer === "remote" ? "코드 쪽이 더 최근" : newer === "local" ? "이 기기 쪽이 더 최근" : "수정 시각 같음";
  return `${parts.join(" · ")} (${who})`;
}

// 할 일 목록을 카테고리별로 묶어 [{ name, items }]
function byCategory(tasks) {
  const groups = new Map();
  for (const t of tasks) {
    if (!groups.has(t.category)) groups.set(t.category, []);
    groups.get(t.category).push(t);
  }
  return [...groups].map(([name, items]) => ({ name, items }));
}

function Group({ icon, title, count, preview, note, open, onToggle, children }) {
  if (count === 0) return null;
  return (
    <View style={styles.group}>
      <Pressable onPress={onToggle} style={styles.groupHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Ionicons name={icon} size={16} color="#4f534c" />
        <Text style={styles.groupTitle}>{title}</Text>
        <Text style={styles.groupCount}>{count}개</Text>
        <Ionicons name={open ? "chevron-down" : "chevron-forward"} size={14} color="#81867d" />
      </Pressable>
      {!open && preview ? <Text style={styles.preview} numberOfLines={2}>{preview}</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {open && (
        // 펼친 목록은 높이가 정해진 칸 안에서만 스크롤해서 창이 화면 밖으로 넘치지 않게 한다
        <ScrollView style={styles.detail} nestedScrollEnabled>
          {children}
        </ScrollView>
      )}
    </View>
  );
}

function previewOf(titles) {
  if (titles.length === 0) return null;
  const shown = titles.slice(0, PREVIEW).map((t) => `· ${t}`).join("  ");
  return titles.length > PREVIEW ? `${shown}  외 ${titles.length - PREVIEW}개` : shown;
}

function TaskDetail({ tasks }) {
  const shown = tasks.slice(0, DETAIL_MAX);
  return (
    <>
      {byCategory(shown).map((g) => (
        <View key={g.name}>
          <Text style={styles.catHead}>{g.name} ({g.items.length})</Text>
          {g.items.map((t) => (
            <Text key={t.id} style={styles.item} numberOfLines={1}>· {t.title}{t.done ? " (완료)" : ""}</Text>
          ))}
        </View>
      ))}
      {tasks.length > DETAIL_MAX && <Text style={styles.more}>외 {tasks.length - DETAIL_MAX}개</Text>}
    </>
  );
}

// choice: previewSyncCode의 결과 { code, diff, remote } | null
// 내용은 choice가 있을 때만 그리는 Body로 분리한다(React Compiler가 null 값의 속성을 미리 읽지 않도록).
export default function SyncCompareModal({ choice, onMerge, onReplace, onCancel }) {
  return (
    <Modal visible={!!choice} transparent animationType="slide" statusBarTranslucent onRequestClose={onCancel}>
      <View style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onCancel} />
        {choice && <Body choice={choice} onMerge={onMerge} onReplace={onReplace} onCancel={onCancel} />}
      </View>
    </Modal>
  );
}

function Body({ choice, onMerge, onReplace, onCancel }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(null);
  const toggle = (key) => setOpen((cur) => (cur === key ? null : key));
  const close = onCancel;

  const d = choice.diff;
  const catCount = d.onlyLocalCategories.length + d.onlyRemoteCategories.length;

  return (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.title}>이 기기와 코드 {formatCode(choice.code)}의 할 일이 달라요</Text>
            <Text style={styles.counts}>이 기기 {d.localCount}개 · 코드 목록 {d.remoteCount}개 · 같은 할 일 {d.sameCount}개</Text>

            <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
              <Group
                icon="phone-portrait-outline" title="이 기기에만 있음" count={d.onlyLocal.length}
                preview={previewOf(d.onlyLocal.map((t) => t.title))}
                note="'바꾸기'를 고르면 이 할 일은 사라져요"
                open={open === "local"} onToggle={() => toggle("local")}
              >
                <TaskDetail tasks={d.onlyLocal} />
              </Group>
              <Group
                icon="cloud-outline" title="코드 목록에만 있음" count={d.onlyRemote.length}
                preview={previewOf(d.onlyRemote.map((t) => t.title))}
                open={open === "remote"} onToggle={() => toggle("remote")}
              >
                <TaskDetail tasks={d.onlyRemote} />
              </Group>
              <Group
                icon="swap-horizontal" title="양쪽에 있지만 내용이 다름" count={d.different.length}
                preview={previewOf(d.different.map((x) => x.local.title))}
                note="'합치기'를 고르면 더 최근에 수정한 쪽이 남아요"
                open={open === "diff"} onToggle={() => toggle("diff")}
              >
                {d.different.slice(0, DETAIL_MAX).map((x) => (
                  <View key={x.id} style={styles.diffItem}>
                    <Text style={styles.item} numberOfLines={1}>· {x.local.title}</Text>
                    <Text style={styles.diffText}>{diffText(x)}</Text>
                  </View>
                ))}
                {d.different.length > DETAIL_MAX && <Text style={styles.more}>외 {d.different.length - DETAIL_MAX}개</Text>}
              </Group>
              <Group
                icon="warning-outline" title="제목이 같은 할 일" count={d.duplicateTitles.length}
                preview={previewOf(d.duplicateTitles)}
                note="양쪽에서 따로 만든 같은 할 일이라 합치면 중복될 수 있어요"
                open={open === "dup"} onToggle={() => toggle("dup")}
              >
                {d.duplicateTitles.slice(0, DETAIL_MAX).map((t) => (
                  <Text key={t} style={styles.item} numberOfLines={1}>· {t}</Text>
                ))}
              </Group>
              <Group
                icon="pricetag-outline" title="카테고리 차이" count={catCount}
                preview={[
                  d.onlyLocalCategories.length ? `이 기기에만: ${d.onlyLocalCategories.join(", ")}` : null,
                  d.onlyRemoteCategories.length ? `코드 목록에만: ${d.onlyRemoteCategories.join(", ")}` : null,
                ].filter(Boolean).join(" / ")}
                note="카테고리는 목록 전체 중 더 최근에 바뀐 쪽 하나가 남아요"
                open={open === "cat"} onToggle={() => toggle("cat")}
              >
                {d.onlyLocalCategories.map((n) => <Text key={`l-${n}`} style={styles.item}>· {n} (이 기기에만)</Text>)}
                {d.onlyRemoteCategories.map((n) => <Text key={`r-${n}`} style={styles.item}>· {n} (코드 목록에만)</Text>)}
              </Group>
            </ScrollView>

            {/* 선택 버튼은 항상 아래에 고정 */}
            <Pressable onPress={onMerge} style={[styles.btn, styles.mainBtn]}>
              <Text style={styles.mainText}>합치기 → 결과 {d.mergeCount}개</Text>
            </Pressable>
            <Pressable onPress={onReplace} style={[styles.btn, styles.grayBtn]}>
              <Text style={styles.grayText}>
                코드 목록으로 바꾸기 → 결과 {d.replaceCount}개{d.onlyLocal.length ? ` (이 기기 ${d.onlyLocal.length}개 삭제)` : ""}
              </Text>
            </Pressable>
            <Pressable onPress={close} style={styles.cancel}>
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
          </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(31,33,30,.4)" },
  sheet: { maxHeight: "90%", backgroundColor: "#fbfaf7", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 20 },
  title: { fontSize: 17, fontWeight: "800", color: "#171815" },
  counts: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#6d7169" },
  body: { flexGrow: 0, flexShrink: 1, marginTop: 10, marginBottom: 6 },
  group: { marginTop: 8, padding: 12, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e3dc" },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  groupTitle: { flex: 1, fontSize: 13, fontWeight: "800", color: "#20221e" },
  groupCount: { fontSize: 13, fontWeight: "800", color: "#171815" },
  preview: { marginTop: 6, fontSize: 12, fontWeight: "600", color: "#4f534c" },
  note: { marginTop: 4, fontSize: 11, fontWeight: "600", color: "#81867d" },
  detail: { maxHeight: 220, marginTop: 8 },
  catHead: { marginTop: 6, fontSize: 12, fontWeight: "800", color: "#6d7169" },
  item: { marginTop: 3, fontSize: 12, fontWeight: "600", color: "#20221e" },
  diffItem: { marginTop: 4 },
  diffText: { marginLeft: 10, fontSize: 11, fontWeight: "600", color: "#6d7169" },
  more: { marginTop: 6, fontSize: 12, fontWeight: "700", color: "#81867d" },
  btn: { alignItems: "center", paddingVertical: 13, paddingHorizontal: 12, borderRadius: 99, marginTop: 8 },
  mainBtn: { backgroundColor: "#d7e868" },
  mainText: { fontSize: 14, fontWeight: "800", color: "#171815" },
  grayBtn: { backgroundColor: "#eeeee9" },
  grayText: { fontSize: 13, fontWeight: "700", color: "#555951", textAlign: "center" },
  cancel: { alignItems: "center", paddingVertical: 10 },
  cancelText: { fontSize: 13, fontWeight: "700", color: "#6d7169" },
});
