<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import AppLayout from '../components/layout/AppLayout.vue';
import { useDisputesStore, type DisputeAction } from '../stores/disputes';
import type { DisputeAction as GigDisputeAction, DisputeStatus, GigDispute } from '../types';
import {
  AlertCircle,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coins,
  History,
  LoaderCircle,
  MessageSquareText,
  Search,
  Send,
  ShieldAlert,
  UserRound,
} from 'lucide-vue-next';

const disputeStore = useDisputesStore();
const searchQuery = ref('');
const statusFilter = ref<'all' | DisputeStatus>('all');
const selectedDisputeId = ref('');
const activeAction = ref<DisputeAction | null>(null);
const actionMessage = ref('');
const actionFeedback = ref('');
const submitError = ref('');

const selectedDispute = computed(() => disputeStore.selectedDispute);
const actionHistory = computed(() =>
  [...(selectedDispute.value?.actions ?? [])].sort(
    (first, second) =>
      new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime(),
  ),
);

const filteredDisputes = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();

  return disputeStore.disputes.filter(dispute => {
    const matchesStatus = statusFilter.value === 'all' || dispute.status === statusFilter.value;
    const matchesSearch =
      !query ||
      dispute.subject.toLowerCase().includes(query) ||
      dispute.gig.title.toLowerCase().includes(query) ||
      dispute.reportedBy.fullName.toLowerCase().includes(query) ||
      dispute.id.toLowerCase().includes(query);

    return matchesStatus && matchesSearch;
  });
});

const openCount = computed(
  () => disputeStore.disputes.filter(dispute => ['open', 'in_review'].includes(dispute.status)).length,
);
const escalatedCount = computed(
  () => disputeStore.disputes.filter(dispute => dispute.status === 'escalated').length,
);
const resolvedCount = computed(
  () => disputeStore.disputes.filter(dispute => ['resolved', 'closed'].includes(dispute.status)).length,
);

const canManageSelected = computed(
  () => !!selectedDispute.value && !['resolved', 'closed'].includes(selectedDispute.value.status),
);
const canCloseSelected = computed(
  () => selectedDispute.value && ['resolved', 'escalated'].includes(selectedDispute.value.status),
);

function statusLabel(status: DisputeStatus) {
  return status.replace('_', ' ').replace(/\b\w/g, character => character.toUpperCase());
}

function statusClass(status: DisputeStatus) {
  if (status === 'open') return 'bg-amber-100 text-amber-800';
  if (status === 'in_review') return 'bg-blue-100 text-blue-800';
  if (status === 'escalated') return 'bg-orange-100 text-orange-800';
  if (status === 'resolved') return 'bg-emerald-100 text-emerald-800';
  return 'bg-slate-100 text-slate-700';
}

function actionLabel(action: DisputeAction) {
  return {
    respond: 'Respond',
    escalate: 'Escalate',
    resolve: 'Resolve',
    close: 'Close dispute',
  }[action];
}

function actionPrompt(action: DisputeAction) {
  if (action === 'respond') return 'Write a response for the dispute record.';
  if (action === 'escalate') return 'Explain why this issue needs further review.';
  if (action === 'resolve') return 'Describe the resolution. This will be saved as the final resolution.';
  return 'Add a closing note to the dispute history.';
}

function selectDispute(dispute: GigDispute) {
  selectedDisputeId.value = dispute.id;
  activeAction.value = null;
  actionMessage.value = '';
  actionFeedback.value = '';
  submitError.value = '';
  void disputeStore.fetchDispute(dispute.id);
}

function beginAction(action: DisputeAction) {
  activeAction.value = action;
  actionMessage.value = '';
  actionFeedback.value = '';
  submitError.value = '';
}

async function submitAction() {
  const dispute = selectedDispute.value;
  const action = activeAction.value;
  const message = actionMessage.value.trim();

  if (!dispute || !action || message.length < 3) {
    submitError.value = 'Enter at least 3 characters to record this action.';
    return;
  }

  submitError.value = '';
  try {
    const updated = await disputeStore.applyAction(dispute.id, action, message);
    actionFeedback.value = `${actionLabel(action)} saved to the dispute history.`;
    activeAction.value = null;
    actionMessage.value = '';
    selectedDisputeId.value = updated.id;
  } catch {
    submitError.value = disputeStore.error || 'Could not save this action. Please try again.';
  }
}

function actionDescription(action: GigDisputeAction) {
  return `${action.actionType.charAt(0).toUpperCase()}${action.actionType.slice(1)} by ${
    action.performedBy?.fullName || 'a community member'
  }`;
}

onMounted(() => {
  void disputeStore.fetchDisputes();
});
</script>

<template>
  <AppLayout>
    <section class="space-y-6">
      <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-sm font-semibold tracking-wide text-msu-maroon">COMMUNITY OPERATIONS</p>
          <h1 class="mt-1 text-2xl font-bold text-slate-900">Gig disputes</h1>
          <p class="mt-2 max-w-2xl text-sm text-slate-500">
            Review reported gig issues, follow the work history, and record each resolution step.
          </p>
        </div>
        <div class="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm sm:self-auto">
          <History class="h-4 w-4 text-msu-maroon" />
          Every manager action is recorded
        </div>
      </header>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between text-sm text-slate-500">
            Needs attention <Clock3 class="h-4 w-4 text-amber-600" />
          </div>
          <p class="mt-2 text-2xl font-bold text-slate-900">{{ openCount }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between text-sm text-slate-500">
            Escalated <ArrowUpRight class="h-4 w-4 text-orange-600" />
          </div>
          <p class="mt-2 text-2xl font-bold text-slate-900">{{ escalatedCount }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between text-sm text-slate-500">
            Resolved or closed <CheckCircle2 class="h-4 w-4 text-emerald-600" />
          </div>
          <p class="mt-2 text-2xl font-bold text-slate-900">{{ resolvedCount }}</p>
        </div>
      </div>

      <div class="grid items-start gap-5 xl:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.5fr)]">
        <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Dispute list">
          <div class="border-b border-slate-200 p-4">
            <h2 class="font-bold text-slate-900">Reported issues</h2>
            <div class="mt-3 flex flex-col gap-2 sm:flex-row xl:flex-col 2xl:flex-row">
              <label class="relative min-w-0 flex-1">
                <Search class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  v-model="searchQuery"
                  type="search"
                  placeholder="Search disputes..."
                  aria-label="Search disputes"
                  class="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-msu-maroon focus:ring-2 focus:ring-red-100"
                />
              </label>
              <select
                v-model="statusFilter"
                aria-label="Filter disputes by status"
                class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-msu-maroon"
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="in_review">In review</option>
                <option value="escalated">Escalated</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <div v-if="disputeStore.loading && !disputeStore.disputes.length" class="p-8 text-center text-sm text-slate-500" role="status">
            <LoaderCircle class="mx-auto mb-2 h-5 w-5 animate-spin text-msu-maroon" />
            Loading reported issues...
          </div>
          <div v-else-if="disputeStore.error && !disputeStore.disputes.length" class="p-6 text-center" role="alert">
            <p class="text-sm text-red-700">{{ disputeStore.error }}</p>
            <button
              type="button"
              :disabled="disputeStore.loading"
              @click="disputeStore.fetchDisputes()"
              class="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {{ disputeStore.loading ? 'Retrying...' : 'Retry' }}
            </button>
          </div>
          <div v-else-if="filteredDisputes.length" class="max-h-[720px] divide-y divide-slate-100 overflow-y-auto">
            <button
              v-for="dispute in filteredDisputes"
              :key="dispute.id"
              type="button"
              @click="selectDispute(dispute)"
              :aria-current="selectedDisputeId === dispute.id ? 'true' : undefined"
              :class="[
                'w-full border-l-4 p-4 text-left transition-colors hover:bg-slate-50',
                selectedDisputeId === dispute.id
                  ? 'border-msu-maroon bg-red-50/40'
                  : 'border-transparent',
              ]"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate font-semibold text-slate-900">{{ dispute.subject }}</p>
                  <p class="mt-1 truncate text-sm text-slate-600">{{ dispute.gig.title }}</p>
                </div>
                <span :class="['shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold', statusClass(dispute.status)]">
                  {{ statusLabel(dispute.status) }}
                </span>
              </div>
              <div class="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                <span class="truncate">{{ dispute.reportedBy.fullName }}</span>
                <span class="shrink-0">{{ new Date(dispute.createdAt).toLocaleDateString() }}</span>
              </div>
            </button>
          </div>
          <div v-else class="p-8 text-center">
            <ShieldAlert class="mx-auto h-8 w-8 text-slate-300" />
            <p class="mt-3 font-medium text-slate-700">
              {{ disputeStore.disputes.length ? 'No matching disputes' : 'No gig issues reported' }}
            </p>
            <p class="mt-1 text-sm text-slate-500">
              {{ disputeStore.disputes.length ? 'Try another search or status filter.' : 'Newly reported issues will appear here.' }}
            </p>
          </div>
        </section>

        <section class="min-h-[520px] rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Selected dispute details">
          <div v-if="disputeStore.detailLoading" class="flex min-h-[520px] flex-col items-center justify-center p-8 text-sm text-slate-500" role="status">
            <LoaderCircle class="mb-3 h-6 w-6 animate-spin text-msu-maroon" />
            Loading dispute history...
          </div>
          <div v-else-if="disputeStore.detailError" class="flex min-h-[520px] flex-col items-center justify-center p-8 text-center" role="alert">
            <AlertCircle class="h-8 w-8 text-red-500" />
            <p class="mt-3 text-sm text-red-700">{{ disputeStore.detailError }}</p>
            <button
              v-if="selectedDisputeId"
              type="button"
              @click="disputeStore.fetchDispute(selectedDisputeId)"
              class="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
          <div v-else-if="selectedDispute" class="divide-y divide-slate-200">
            <div class="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
              <div class="min-w-0">
                <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Dispute details</p>
                <h2 class="mt-1 text-xl font-bold text-slate-900">{{ selectedDispute.subject }}</h2>
                <p class="mt-1 break-all text-xs text-slate-400">Reference {{ selectedDispute.id }}</p>
              </div>
              <span :class="['rounded-full px-3 py-1.5 text-xs font-semibold', statusClass(selectedDispute.status)]">
                {{ statusLabel(selectedDispute.status) }}
              </span>
            </div>

            <div class="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(230px,0.8fr)]">
              <div class="space-y-5">
                <div>
                  <h3 class="text-sm font-semibold text-slate-900">Issue description</h3>
                  <p class="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                    {{ selectedDispute.description }}
                  </p>
                </div>
                <div v-if="selectedDispute.resolution" class="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <div class="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle2 class="h-4 w-4" />
                    Recorded resolution
                  </div>
                  <p class="mt-2 whitespace-pre-wrap text-sm leading-6 text-emerald-900">{{ selectedDispute.resolution }}</p>
                </div>
              </div>

              <aside class="space-y-3 rounded-lg border border-slate-200 p-4">
                <div class="flex items-start gap-3">
                  <BriefcaseBusiness class="mt-0.5 h-4 w-4 shrink-0 text-msu-maroon" />
                  <div class="min-w-0">
                    <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Related gig</p>
                    <p class="mt-1 font-semibold text-slate-900">{{ selectedDispute.gig.title }}</p>
                    <p class="mt-1 text-xs text-slate-500">
                      {{ selectedDispute.gig.category }} · {{ selectedDispute.gig.status.replace('_', ' ') }}
                    </p>
                  </div>
                </div>
                <p class="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-600">
                  {{ selectedDispute.gig.description }}
                </p>
                <div class="flex items-start gap-3 text-sm">
                  <Coins class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <p class="text-xs font-semibold text-slate-700">Compensation</p>
                    <p class="mt-0.5 text-xs text-slate-500">PHP {{ Number(selectedDispute.gig.compensationAmount).toLocaleString() }}</p>
                  </div>
                </div>
                <div class="flex items-start gap-3 text-sm">
                  <UserRound class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <p class="text-xs font-semibold text-slate-700">Posted by</p>
                    <p class="mt-0.5 text-xs text-slate-500">{{ selectedDispute.gig.postedBy?.fullName || 'Not available' }}</p>
                  </div>
                </div>
                <div class="flex items-start gap-3 text-sm">
                  <UserRound class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <p class="text-xs font-semibold text-slate-700">Assigned student</p>
                    <p class="mt-0.5 text-xs text-slate-500">{{ selectedDispute.gig.assignedTo?.fullName || 'No student assigned' }}</p>
                  </div>
                </div>
                <div class="flex items-start gap-3 text-sm">
                  <CalendarDays class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <p class="text-xs font-semibold text-slate-700">Gig timeline</p>
                    <p class="mt-0.5 text-xs text-slate-500">Posted {{ new Date(selectedDispute.gig.createdAt).toLocaleString() }}</p>
                    <p v-if="selectedDispute.gig.updatedAt" class="mt-1 text-xs text-slate-500">
                      Last updated {{ new Date(selectedDispute.gig.updatedAt).toLocaleString() }}
                    </p>
                  </div>
                </div>
                <div class="border-t border-slate-100 pt-3">
                  <p class="text-xs font-semibold text-slate-700">Reported by</p>
                  <p class="mt-1 text-xs text-slate-500">{{ selectedDispute.reportedBy.fullName }}</p>
                  <p class="text-xs text-slate-500">{{ selectedDispute.reportedBy.email }}</p>
                </div>
                <div v-if="selectedDispute.assignedManager" class="border-t border-slate-100 pt-3">
                  <p class="text-xs font-semibold text-slate-700">Assigned manager</p>
                  <p class="mt-1 text-xs text-slate-500">{{ selectedDispute.assignedManager.fullName }}</p>
                </div>
              </aside>
            </div>

            <div class="p-5 sm:p-6">
              <div class="flex items-center gap-2">
                <History class="h-4 w-4 text-msu-maroon" />
                <h3 class="text-sm font-semibold text-slate-900">Resolution history</h3>
                <span class="text-xs text-slate-400">{{ selectedDispute.actions?.length || 0 }} actions</span>
              </div>

              <ol v-if="actionHistory.length" class="mt-4 space-y-4">
                <li v-for="action in actionHistory" :key="action.id" class="relative flex gap-3">
                  <span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100">
                    <MessageSquareText class="h-3.5 w-3.5 text-slate-600" />
                  </span>
                  <div class="min-w-0 flex-1 rounded-lg bg-slate-50 p-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-sm font-semibold text-slate-800">{{ actionDescription(action) }}</p>
                      <time class="text-xs text-slate-400">{{ new Date(action.createdAt).toLocaleString() }}</time>
                    </div>
                    <p class="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-600">{{ action.message }}</p>
                  </div>
                </li>
              </ol>
              <p v-else class="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                No action history was returned for this dispute.
              </p>
            </div>

            <div class="space-y-4 bg-slate-50/70 p-5 sm:p-6">
              <div v-if="actionFeedback" role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                {{ actionFeedback }}
              </div>
              <div v-if="disputeStore.error || submitError" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {{ submitError || disputeStore.error }}
              </div>

              <div v-if="canManageSelected || canCloseSelected" class="flex flex-wrap gap-2">
                <button
                  v-if="canManageSelected"
                  type="button"
                  @click="beginAction('respond')"
                  class="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <MessageSquareText class="h-4 w-4" /> Respond
                </button>
                <button
                  v-if="canManageSelected"
                  type="button"
                  @click="beginAction('escalate')"
                  class="inline-flex items-center gap-2 rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm font-semibold text-orange-800 hover:bg-orange-50"
                >
                  <ArrowUpRight class="h-4 w-4" /> Escalate
                </button>
                <button
                  v-if="canManageSelected"
                  type="button"
                  @click="beginAction('resolve')"
                  class="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 class="h-4 w-4" /> Resolve
                </button>
                <button
                  v-if="canCloseSelected"
                  type="button"
                  @click="beginAction('close')"
                  class="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <CheckCircle2 class="h-4 w-4" /> Close dispute
                </button>
              </div>

              <form v-if="activeAction" @submit.prevent="submitAction" class="rounded-lg border border-slate-200 bg-white p-4">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 class="text-sm font-bold text-slate-900">{{ actionLabel(activeAction) }} dispute</h4>
                    <p class="mt-1 text-xs text-slate-500">{{ actionPrompt(activeAction) }}</p>
                  </div>
                  <button
                    type="button"
                    @click="activeAction = null; submitError = ''"
                    class="rounded px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
                <label class="mt-3 block">
                  <span class="sr-only">{{ actionLabel(activeAction) }} note</span>
                  <textarea
                    v-model="actionMessage"
                    rows="3"
                    minlength="3"
                    required
                    :placeholder="activeAction === 'resolve' ? 'Describe the outcome...' : 'Add a note to the action history...'"
                    class="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-msu-maroon focus:ring-2 focus:ring-red-100"
                  />
                </label>
                <div class="mt-3 flex justify-end">
                  <button
                    type="submit"
                    :disabled="disputeStore.actionLoading || actionMessage.trim().length < 3"
                    class="inline-flex items-center gap-2 rounded-lg bg-msu-maroon px-4 py-2 text-sm font-semibold text-white hover:bg-msu-darkmaroon disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <LoaderCircle v-if="disputeStore.actionLoading" class="h-4 w-4 animate-spin" />
                    <Send v-else class="h-4 w-4" />
                    {{ disputeStore.actionLoading ? 'Saving...' : `Save ${actionLabel(activeAction).toLowerCase()}` }}
                  </button>
                </div>
              </form>

              <p v-if="!canManageSelected && !canCloseSelected" class="text-sm text-slate-500">
                This dispute is {{ statusLabel(selectedDispute.status).toLowerCase() }}. Its action history remains available for review.
              </p>
            </div>
          </div>
          <div v-else class="flex min-h-[520px] flex-col items-center justify-center p-8 text-center">
            <div class="flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
              <ShieldAlert class="h-6 w-6 text-msu-maroon" />
            </div>
            <h2 class="mt-4 font-semibold text-slate-800">Choose a reported issue</h2>
            <p class="mt-1 max-w-sm text-sm text-slate-500">
              Select a dispute to review its gig history, reported details, and manager actions.
            </p>
          </div>
        </section>
      </div>
    </section>
  </AppLayout>
</template>
