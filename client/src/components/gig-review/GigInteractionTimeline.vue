<script setup lang="ts">
import { computed } from 'vue';
import { Clock3, History, MessageSquare } from 'lucide-vue-next';

interface InteractionEvent {
  id: string;
  actor: string;
  description: string;
  timestamp?: string | null;
}

const props = defineProps<{
  events: InteractionEvent[];
}>();

const chronologicalEvents = computed(() =>
  [...props.events].sort(
    (first, second) => {
      const firstTimestamp = parseTimestamp(first.timestamp);
      const secondTimestamp = parseTimestamp(second.timestamp);

      if (firstTimestamp === null) return secondTimestamp === null ? 0 : 1;
      if (secondTimestamp === null) return -1;
      return firstTimestamp - secondTimestamp;
    },
  ),
);

function parseTimestamp(value?: string | null): number | null {
  if (!value) return null;

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatTimestamp(value?: string | null) {
  const timestamp = parseTimestamp(value);
  if (timestamp === null) return 'Timestamp unavailable';

  const date = new Date(timestamp);
  return date.toLocaleString();
}
</script>

<template>
  <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div
      v-if="!chronologicalEvents.length"
      class="py-8 text-center"
    >
      <History class="mx-auto h-8 w-8 text-slate-300" />
      <p class="mt-3 font-semibold text-slate-700">No interaction history</p>
      <p class="mt-1 text-sm text-slate-500">
        No events are available for this gig.
      </p>
    </div>

    <ol v-else class="space-y-0">
      <li
        v-for="(event, index) in chronologicalEvents"
        :key="event.id"
        class="relative flex gap-4 pb-6 last:pb-0"
      >
        <div class="relative flex w-5 shrink-0 justify-center">
          <span
            v-if="index < chronologicalEvents.length - 1"
            class="absolute top-5 h-full w-px bg-slate-200"
          />
          <span class="relative z-10 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-msu-maroon/10 text-msu-maroon ring-4 ring-white">
            <MessageSquare class="h-3 w-3" />
          </span>
        </div>

        <div class="min-w-0 flex-1 rounded-lg border border-slate-100 bg-slate-50/70 p-3">
          <div class="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <p class="text-sm font-semibold text-slate-900">{{ event.actor }}</p>
            <p class="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
              <Clock3 class="h-3.5 w-3.5" />
              {{ formatTimestamp(event.timestamp) }}
            </p>
          </div>
          <p class="mt-1 text-sm leading-6 text-slate-600">
            {{ event.description }}
          </p>
        </div>
      </li>
    </ol>
  </div>
</template>
