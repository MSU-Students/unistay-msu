<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppLayout from '../components/layout/AppLayout.vue';
import { useGigsStore } from '../stores/gigs';
import {
  GigFlag,
  GigFlagAdminAction,
  GigFlagReason,
  GigFlagStatus,
} from '../types';
import { Flag, RefreshCw } from 'lucide-vue-next';

const gigsStore = useGigsStore();
const flags = ref<GigFlag[]>([]);
const loading = ref(false);
const updatingFlagId = ref<string | null>(null);
const error = ref<string | null>(null);
const feedback = ref<string | null>(null);
const selectedReason = ref<GigFlagReason | ''>('');
const selectedStatus = ref<GigFlagStatus | ''>('');

const reasons: GigFlagReason[] = [
  'Policy Violation',
  'Suspicious / Scam',
  'Inappropriate Content',
  'Safety Concern',
  'Spam / Duplicate',
  'Pricing / Fee Issue',
  'Other',
];

const statuses: Array<{ value: GigFlagStatus; label: string }> = [
  { value: 'pending_review', label: 'Pending review' },
  { value: 'under_review', label: 'Under review' },
  { value: 'dismissed', label: 'Dismissed' },
];

async function loadFlags() {
  loading.value = true;
  error.value = null;
  try {
    flags.value = await gigsStore.fetchFlagQueue({
      reason: selectedReason.value || undefined,
      status: selectedStatus.value || undefined,
    });
  } catch {
    error.value = 'Unable to load flagged gigs. Check your connection and try again.';
  } finally {
    loading.value = false;
  }
}

async function takeAction(flag: GigFlag, action: GigFlagAdminAction) {
  const confirmation = action === 'suspend_gig'
    ? `Hide “${flag.gig.title}” from the gig board?`
    : action === 'dismiss'
      ? 'Dismiss this flag?'
      : 'Move this flag under review?';
  if (!window.confirm(confirmation)) return;

  updatingFlagId.value = flag.id;
  error.value = null;
  feedback.value = null;
  try {
    await gigsStore.reviewFlag(flag.id, action);
    feedback.value = action === 'suspend_gig'
      ? 'Gig hidden. The moderation action was recorded.'
      : action === 'dismiss'
        ? 'Flag dismissed.'
        : 'Flag moved under review.';
    await loadFlags();
  } catch {
    error.value = 'Unable to update this flag. No review action was confirmed.';
  } finally {
    updatingFlagId.value = null;
  }
}

function displayGigStatus(status: string) {
  if (status === 'assigned') return 'In progress';
  return status.replaceAll('_', ' ');
}

function displayFlagStatus(status: GigFlagStatus) {
  return statuses.find((item) => item.value === status)?.label || status;
}

onMounted(loadFlags);
</script>

<template>
  <AppLayout>
    <main class="space-y-6">
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Flagged Gigs Review Queue</h1>
          <p class="mt-1 text-sm text-slate-600">Review policy, safety, and marketplace reports.</p>
        </div>
        <button
          type="button"
          @click="loadFlags"
          :disabled="loading"
          class="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-60"
        >
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          Refresh
        </button>
      </header>

      <div class="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
        <label class="flex flex-1 flex-col gap-1 text-sm font-medium text-slate-700">
          Reason
          <select v-model="selectedReason" @change="loadFlags" class="rounded-lg border border-slate-300 px-3 py-2">
            <option value="">All reasons</option>
            <option v-for="reason in reasons" :key="reason" :value="reason">{{ reason }}</option>
          </select>
        </label>
        <label class="flex flex-1 flex-col gap-1 text-sm font-medium text-slate-700">
          Review status
          <select v-model="selectedStatus" @change="loadFlags" class="rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Active flags</option>
            <option v-for="status in statuses" :key="status.value" :value="status.value">{{ status.label }}</option>
          </select>
        </label>
      </div>

      <p v-if="feedback" role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
        {{ feedback }}
      </p>
      <p v-if="error" role="alert" class="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        {{ error }}
      </p>

      <div v-if="loading" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading flagged gigs…
      </div>
      <div v-else-if="!error && flags.length === 0" class="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <Flag class="mx-auto h-8 w-8 text-slate-300" />
        <h2 class="mt-3 font-semibold text-slate-800">No flagged gigs in this view</h2>
        <p class="mt-1 text-sm text-slate-500">New reports will appear here for administrative review.</p>
      </div>

      <section v-else-if="!loading" class="space-y-4">
        <article
          v-for="flag in flags"
          :key="flag.id"
          class="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-bold text-slate-900">{{ flag.gig.title }}</h2>
                <span class="rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">{{ flag.gig.category }}</span>
                <span class="rounded bg-slate-100 px-2 py-1 text-xs font-medium capitalize text-slate-700">
                  {{ displayGigStatus(flag.gig.status) }}{{ flag.gig.isHidden ? ' · hidden' : '' }}
                </span>
              </div>
              <p class="mt-2 text-sm text-slate-600">{{ flag.gig.description }}</p>
            </div>
            <span class="w-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
              {{ displayFlagStatus(flag.status) }}
            </span>
          </div>

          <dl class="grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs font-medium uppercase tracking-wide text-slate-500">Flag reason</dt>
              <dd class="mt-1 font-semibold text-rose-800">{{ flag.reasonCategory }}</dd>
            </div>
            <div>
              <dt class="text-xs font-medium uppercase tracking-wide text-slate-500">Flagged by · date</dt>
              <dd class="mt-1 text-slate-800">
                {{ flag.flaggedBy.fullName }} · {{ new Date(flag.createdAt).toLocaleString() }}
              </dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="text-xs font-medium uppercase tracking-wide text-slate-500">Reporter notes</dt>
              <dd class="mt-1 whitespace-pre-wrap text-slate-700">{{ flag.details || 'No additional notes.' }}</dd>
            </div>
            <div v-if="flag.reviewedAt" class="sm:col-span-2 text-xs text-slate-500">
              Last action {{ flag.adminAction }} by admin {{ flag.reviewedById }} · {{ new Date(flag.reviewedAt).toLocaleString() }}
            </div>
          </dl>

          <div v-if="flag.status !== 'dismissed'" class="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              @click="takeAction(flag, 'under_review')"
              :disabled="updatingFlagId === flag.id"
              class="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60"
            >Under Review</button>
            <button
              type="button"
              @click="takeAction(flag, 'dismiss')"
              :disabled="updatingFlagId === flag.id"
              class="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >Dismiss Flag</button>
            <button
              type="button"
              @click="takeAction(flag, 'suspend_gig')"
              :disabled="updatingFlagId === flag.id || flag.gig.isHidden"
              class="rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >{{ flag.gig.isHidden ? 'Gig Hidden' : 'Suspend / Hide Gig' }}</button>
          </div>
          <div v-if="updatingFlagId === flag.id" role="status" class="text-right text-xs text-slate-500">Saving review action…</div>
        </article>
      </section>
    </main>
  </AppLayout>
</template>
