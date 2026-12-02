import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import TaskItem from "./TaskItem";
import EmptyState from "./EmptyState";

export default function TaskList({ tasks, allTasks, categories, onToggle, onRemove, onEdit, refreshing = false, onRefresh, bottomInset = 0 }) {
  return (
    <FlatList
      style={styles.list}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
      data={tasks}
      extraData={categories}
      keyExtractor={(t) => String(t.id)}
      renderItem={({ item }) => (
        <TaskItem item={item} categories={categories} onToggle={onToggle} onRemove={onRemove} onEdit={onEdit} />
      )}
      ListEmptyComponent={<EmptyState hasAnyTasks={allTasks.length > 0} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      // 목록은 네비게이션 바 뒤까지 그리되, 끝까지 내리면 마지막 항목이 바 위로 올라오게 한다
      contentContainerStyle={[styles.content, { paddingBottom: 24 + bottomInset }]}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 4, paddingBottom: 24, flexGrow: 1 },
  separator: { height: 8 },
});