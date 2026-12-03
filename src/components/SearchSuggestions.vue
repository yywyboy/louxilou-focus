<script setup lang="ts">
interface Props {
  suggestions: string[]
  selectedIndex: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ select: [term: string]; 'update:selectedIndex': [index: number] }>()
</script>

<template>
  <Transition name="dropdown">
    <div v-if="props.suggestions.length > 0" class="suggestions glass" role="listbox">
      <button
        v-for="(s, i) in props.suggestions"
        :key="i"
        class="suggestion-item"
        :class="{ selected: i === props.selectedIndex }"
        role="option"
        :aria-selected="i === props.selectedIndex"
        @click="emit('select', s)"
        @mouseenter="emit('update:selectedIndex', i)"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <span>{{ s }}</span>
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.suggestions {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  border-radius: var(--radius);
  padding: 6px;
}

.suggestion-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  color: var(--ink-dim);
  transition: background 0.1s;
}

.suggestion-item:hover,
.suggestion-item.selected {
  background: var(--bg-hover);
  color: var(--ink);
}

.dropdown-enter-active { transition: all 0.2s var(--ease); }
.dropdown-leave-active { transition: all 0.15s ease; }
.dropdown-enter-from { opacity: 0; transform: translateY(-8px); }
.dropdown-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
