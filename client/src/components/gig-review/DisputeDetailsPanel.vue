<script setup lang="ts">
import { computed } from 'vue';
import {
  Briefcase,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  UserRound,
} from 'lucide-vue-next';

interface DisputeAction {
  id: string;
  actor: string;
  actionDescription: string;
  timestamp: string;
}

interface DisputeDetails {
  id: string;
  gigId: string;
  gigTitle: string;
  reporter: string;
  involvedUser: string;
  description: string;
  status: string;
  resolution: string | null;
  actionHistory?: DisputeAction[] | null;
}

const props = defineProps<{
  dispute: DisputeDetails | null;
}>();

const actionHistory = computed(() => props.dispute?.actionHistory ?? []);

function displayStatus(status: string) {
  return status.replace(/_/g, ' ');
}

function statusClasses(status: string) {
  if (status === 'resolved' || status === 'closed') {
    return 'bg-emerald-100 text-emerald-800';
  }
  if (status === 'escalated') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-amber-100 text-amber-800';
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
</script>

<template>
  <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div v-if="!dispute" class="py-8 text-center">
      <FileText class="mx-auto h-8 w-8 text-slate-300" />
      <p class="mt-3 font-semibold text-slate-700">No dispute selected</p>
      <p class="mt-1 text-sm text-slate-500">
        Choose a dispute from the list to see its details.
      </p>
    </div>

    <div v-else class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Dispute
          </p>
          <h3 class="mt-1 break-all text-base font-bold text-slate-900">
            {{ dispute.id }}
          </h3>
        </div>
        <span
          class="rounded-full px-3 py-1 text-xs font-bold capitalize"
          :class="statusClasses(dispute.status)"
        >
          {{ displayStatus(dispute.status) }}
        </span>
      </div>

      <div class="rounded-lg bg-slate-50 p-4">
        <div class="flex items-start gap-3">
          <Briefcase class="mt-0.5 h-4 w-4 shrink-0 text-msu-maroon" />
          <div>
            <p class="font-semibold text-slate-900">{{ dispute.gigTitle }}</p>
            <p class="mt-1 break-all text-xs text-slate-500">
              Gig ID: {{ dispute.gigId }}
            </p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-slate-100 p-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Reporter
          </p>
          <p class="mt-1 flex items-center gap-2 text-sm font-medium text-slate-800">
            <UserRound class="h-4 w-4 text-slate-400" />
            {{ dispute.reporter }}
          </p>
        </div>
        <div class="rounded-lg border border-slate-100 p-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Involved user
          </p>
          <p class="mt-1 flex items-center gap-2 text-sm font-medium text-slate-800">
            <UserRound class="h-4 w-4 text-slate-400" />
            {{ dispute.involvedUser }}
          </p>
        </div>
      </div>

      <div>
        <h4 class="text-sm font-bold text-slate-900">Dispute description</h4>
        <p class="mt-1 whitespace-pre-line text-sm leading-6 text-slate-600">
          {{ dispute.description }}
        </p>
      </div>

      <div class="rounded-lg border border-slate-200 p-4">
        <div class="flex items-center gap-2">
          <CheckCircle2
            class="h-4 w-4"
            :class="dispute.resolution ? 'text-emerald-600' : 'text-slate-400'"
          />
          <h4 class="text-sm font-bold text-slate-900">Resolution</h4>
        </div>
        <p class="mt-2 text-sm leading-6 text-slate-600">
          {{ dispute.resolution || 'No resolution recorded yet.' }}
        </p>
      </div>

      <div>
        <div class="mb-3 flex items-center gap-2">
          <History class="h-4 w-4 text-slate-500" />
          <h4 class="text-sm font-bold text-slate-900">Dispute action history</h4>
        </div>
        <div v-if="!actionHistory.length" class="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          No dispute actions recorded.
        </div>
        <ol v-else class="space-y-3">
          <li
            v-for="action in actionHistory"
            :key="action.id"
            class="flex gap-3"
          >
            <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-msu-maroon" />
            <div class="min-w-0 flex-1">
              <p class="text-sm text-slate-700">
                <span class="font-semibold text-slate-900">{{ action.actor }}</span>
                {{ action.actionDescription }}
              </p>
              <p class="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Clock3 class="h-3.5 w-3.5" />
                {{ formatTimestamp(action.timestamp) }}
              </p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </div>
</template>
