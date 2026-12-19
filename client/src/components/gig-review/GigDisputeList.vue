<script setup lang="ts">
import { AlertTriangle, ArrowRight, Briefcase, UserRound } from 'lucide-vue-next';

interface DisputeListItem {
  id: string;
  gigId: string;
  gigTitle: string;
  reporter: string;
  involvedUser: string;
  description: string;
  status: string;
  resolution: string | null;
}

defineProps<{
  disputes: DisputeListItem[];
  selectedDisputeId: string | null;
}>();

const emit = defineEmits<{
  (event: 'select', disputeId: string): void;
}>();

function statusClasses(status: string) {
  if (status === 'resolved' || status === 'closed') {
    return 'bg-emerald-100 text-emerald-800';
  }
  if (status === 'escalated') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-amber-100 text-amber-800';
}

function displayStatus(status: string) {
  return status.replace(/_/g, ' ');
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div
      v-if="!disputes.length"
      class="px-6 py-12 text-center"
    >
      <AlertTriangle class="mx-auto h-8 w-8 text-slate-300" />
      <p class="mt-3 font-semibold text-slate-700">No disputes to review</p>
      <p class="mt-1 text-sm text-slate-500">
        Disputes will appear here when they are available.
      </p>
    </div>

    <div v-else class="divide-y divide-slate-100">
      <article
        v-for="dispute in disputes"
        :key="dispute.id"
        class="p-4 transition-colors sm:p-5"
        :class="selectedDisputeId === dispute.id ? 'bg-msu-maroon/5' : 'hover:bg-slate-50'"
      >
        <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {{ dispute.id }}
              </span>
              <span
                class="rounded-full px-2.5 py-1 text-[11px] font-bold capitalize"
                :class="statusClasses(dispute.status)"
              >
                {{ displayStatus(dispute.status) }}
              </span>
            </div>

            <div class="flex items-start gap-2">
              <Briefcase class="mt-0.5 h-4 w-4 shrink-0 text-msu-maroon" />
              <div class="min-w-0">
                <p class="font-semibold text-slate-900">{{ dispute.gigTitle }}</p>
                <p class="mt-0.5 break-all text-xs text-slate-500">
                  Gig ID: {{ dispute.gigId }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              <span class="inline-flex items-center gap-1.5">
                <UserRound class="h-4 w-4 text-slate-400" />
                Reporter: {{ dispute.reporter }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <UserRound class="h-4 w-4 text-slate-400" />
                Involved user: {{ dispute.involvedUser }}
              </span>
            </div>

            <p class="text-sm leading-6 text-slate-700">
              {{ dispute.description }}
            </p>

            <p class="text-sm text-slate-500">
              <span class="font-semibold text-slate-600">Resolution:</span>
              {{ dispute.resolution || 'No resolution recorded' }}
            </p>
          </div>

          <button
            type="button"
            class="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-msu-maroon hover:text-msu-maroon focus:outline-none focus:ring-2 focus:ring-msu-maroon focus:ring-offset-2"
            :aria-pressed="selectedDisputeId === dispute.id"
            @click="emit('select', dispute.id)"
          >
            View Details
            <ArrowRight class="h-3.5 w-3.5" />
          </button>
        </div>
      </article>
    </div>
  </div>
</template>
