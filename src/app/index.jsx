import { useState } from "react";
import { ActivityIndicator, Platform, StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Header from "../components/Header";
import SyncBar from "../components/SyncBar";
import ProgressCard from "../components/ProgressCard";
import FilterTabs from "../components/FilterTabs";
import CategoryFilter from "../components/CategoryFilter";
import CategoryManager from "../components/CategoryManager";
import TaskInput from "../components/TaskInput";
import TaskList from "../components/TaskList";
import TaskEditModal from "../components/TaskEditModal";
import SyncModal from "../components/SyncModal";
import SyncCompareModal from "../components/SyncCompareModal";
import ConflictNotice from "../components/ConflictNotice";
import SaveErrorBanner from "../components/SaveErrorBanner";
import MemoImportSheet from "../components/MemoImportSheet";
import OcrReviewModal from "../components/OcrReviewModal";
import useMemoImport from "../hooks/useMemoImport";
import useTodos from "../hooks/useTodos";

export default function App() {
  const insets = useSafeAreaInsets();
  const {
    loaded,
    tasks, categories, visible,
    filter, setFilter, category, setCategory,
    addTask, toggleTask, removeTask,
    editTask,
    addCategory, renameCategory, deleteCategory, moveCategory,
    syncStatus, pending, syncCode, user,
    createSyncCode, previewSyncCode, joinSyncCode, leaveSync, syncNow,
    conflicts, clearConflicts,
    saveError,
  } = useTodos();
  const [manageOpen, setManageOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [choice, setChoice] = useState(null); // 코드 연결 전 비교 결과
  const [refreshing, setRefreshing] = useState(false);
  const memo = useMemoImport();

  if (!loaded) {
    return (
      <View style={[styles.safe, styles.center]}>
        <ActivityIndicator size="large" color="#171815" />
      </View>
    );
  }

  // 실패 상태에서 누르면 바로 다시 시도하고, 상태를 볼 수 있게 창도 연다
  const openSync = () => {
    if (syncStatus === "error") syncNow();
    setSyncOpen(true);
  };

  // 설정 창을 닫고 비교 창을 연다. iOS는 닫히는 중인 창 위에 새 창을 띄우지 못해 잠깐 기다린다.
  const openChoice = (result) => {
    setSyncOpen(false);
    setTimeout(() => setChoice(result), Platform.OS === "ios" ? 400 : 0);
  };

  // React Compiler가 이 함수의 의존값을 렌더링 중에 미리 읽으므로 choice가 null이어도 안전하게 ?. 로 읽는다
  const decide = (mode) => {
    joinSyncCode(choice?.code, mode, choice?.remote);
    setChoice(null);
  };

  // 고른 후보를 기존 addTask로 하나씩 추가. addTask는 맨 앞에 넣으므로 메모 순서가 유지되게 거꾸로 넣는다.
  const saveMemo = async (titles, cat) => {
    [...titles].reverse().forEach((t) => addTask(t, cat));
    await memo.finish();
  };

  const refresh = async () => {
    setRefreshing(true);
    await syncNow();
    setRefreshing(false);
  };

  return (
    <View style={[styles.safe, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.top}>
        <Header onSettings={() => setSyncOpen(true)} />
        {saveError && <SaveErrorBanner />}
        <SyncBar status={syncStatus} pending={pending} syncCode={syncCode} onPress={openSync} />
        <ProgressCard tasks={tasks} />
        <FilterTabs filter={filter} setFilter={setFilter} count={visible.length} />
        <CategoryFilter
          categories={categories}
          category={category}
          setCategory={setCategory}
          onManage={() => setManageOpen(true)}
        />
        <TaskInput categories={categories} onAdd={addTask} onImport={memo.open} />
      </View>

      <TaskList
        tasks={visible}
        allTasks={tasks}
        categories={categories}
        onToggle={toggleTask}
        onRemove={removeTask}
        onEdit={(item) => setEditing(item)}
        refreshing={refreshing}
        onRefresh={refresh}
        bottomInset={insets.bottom}
      />

      <CategoryManager
        visible={manageOpen}
        categories={categories}
        onClose={() => setManageOpen(false)}
        onAdd={addCategory}
        onRename={renameCategory}
        onDelete={deleteCategory}
        onMove={moveCategory}
      />

      <TaskEditModal
        task={editing}
        categories={categories}
        onSave={editTask}
        onClose={() => setEditing(null)}
      />

      <SyncModal
        visible={syncOpen}
        user={user}
        syncCode={syncCode}
        status={syncStatus}
        pending={pending}
        onCreate={createSyncCode}
        onPreview={previewSyncCode}
        onChoose={openChoice}
        onLeave={leaveSync}
        onSyncNow={syncNow}
        onClose={() => setSyncOpen(false)}
      />

      <SyncCompareModal
        choice={choice}
        onMerge={() => decide("merge")}
        onReplace={() => decide("replace")}
        onCancel={() => setChoice(null)}
      />

      <MemoImportSheet
        visible={memo.sheetOpen}
        busy={memo.busy}
        permissionDenied={memo.permissionDenied}
        onPick={memo.pick}
        onClose={memo.closeSheet}
      />

      <OcrReviewModal result={memo.result} categories={categories} onSave={saveMemo} onClose={memo.finish} />

      <ConflictNotice
        conflicts={conflicts}
        visible={!syncOpen && !choice && !editing && !manageOpen && !memo.sheetOpen && !memo.result}
        onClose={clearConflicts}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8f8f6" },
  center: { alignItems: "center", justifyContent: "center" },
  top: { paddingHorizontal: 24 },
});
