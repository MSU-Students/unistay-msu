<script setup lang="ts">
import { computed, onMounted } from 'vue';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  RefreshCw,
} from 'lucide-vue-next';
import AppLayout from '../components/layout/AppLayout.vue';
import { useComplianceStore } from '../stores/compliance';

const complianceStore = useComplianceStore();
const currentPage = computed(() => complianceStore.activity?.page ?? 1);
const totalPages = computed(() =>
  Math.max(
    1,
    Math.ceil(
      (complianceStore.activity?.total ?? 0) /
        (complianceStore.activity?.limit ?? 20),
    ),
  ),
);

function changePage(page: number) {
  if (page < 1 || page > totalPages.value) return;
  void complianceStore.fetchActivity(page);
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatAction(action: string) {
  return action
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDetails(details: Record<string, unknown> | null) {
  if (!details || Object.keys(details).length === 0) return '—';

  return Object.entries(details)
    .map(([key, value]) => {
      const label = key.replace(/([A-Z])/g, ' $1').toLowerCase();
      const text =
        typeof value === 'string'
          ? value
          : JSON.stringify(value) ?? String(value);
      return `${label}: ${text}`;
    })
    .join(' · ');
}

onMounted(() => {
  void complianceStore.fetchReport();
  void complianceStore.fetchActivity(1);
});
</script>

<template>
  <AppLayout>
    <section class="space-y-6">
      <header class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-sm font-semibold uppercase tracking-wide text-msu-maroon">
            University administration
          </p>
          <h1 class="mt-1 text-2xl font-bold text-slate-900">
            Gig Compliance Reporting
          </h1>
          <p class="mt-2 text-sm text-slate-500">
            Review gig totals and the audit history of moderation activity.
          </p>
        </div>

        <div class="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            :disabled="complianceStore.exportLoading"
            @click="complianceStore.exportCsv"
            class="inline-flex items-center gap-2 rounded-lg bg-msu-maroon px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-msu-darkmaroon disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download class="h-4 w-4" />
            {{ complianceStore.exportLoading ? 'Preparing CSV…' : 'Export CSV' }}
          </button>
          <p
            v-if="complianceStore.exportError"
            role="alert"
            class="max-w-sm text-right text-xs text-red-700"
          >
            {{ complianceStore.exportError }}
          </p>
        </div>
      </header>

      <div
        v-if="complianceStore.reportError"
        role="alert"
        class="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-start gap-2">
          <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
          <p>{{ complianceStore.reportError }}</p>
        </div>
        <button
          type="button"
          :disabled="complianceStore.reportLoading"
          @click="complianceStore.fetchReport"
          class="inline-flex items-center gap-2 self-start rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold hover:bg-red-100 disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw class="h-3.5 w-3.5" />
          Retry
        </button>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-slate-500">Gigs created</p>
            <span class="rounded-lg bg-red-50 p-2 text-msu-maroon">
              <Briefcase class="h-5 w-5" />
            </span>
          </div>
          <p
            class="mt-3 text-3xl font-bold text-slate-900"
            aria-live="polite"
          >
            {{
              complianceStore.reportLoading
                ? '…'
                : complianceStore.report?.totalCreated ?? '—'
            }}
          </p>
          <p class="mt-1 text-xs text-slate-500">All retained gig records</p>
        </article>

        <article class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-slate-500">Gigs completed</p>
            <span class="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <CheckCircle2 class="h-5 w-5" />
            </span>
          </div>
          <p class="mt-3 text-3xl font-bold text-slate-900" aria-live="polite">
            {{
              complianceStore.reportLoading
                ? '…'
                : complianceStore.report?.totalCompleted ?? '—'
            }}
          </p>
          <p class="mt-1 text-xs text-slate-500">Currently marked completed</p>
        </article>

        <article class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 xl:col-span-1">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-slate-500">Gigs disputed</p>
            <span class="rounded-lg bg-amber-50 p-2 text-amber-700">
              <ClipboardList class="h-5 w-5" />
            </span>
          </div>
          <p class="mt-3 text-3xl font-bold text-slate-900" aria-live="polite">
            {{
              complianceStore.reportLoading
                ? '…'
                : complianceStore.report?.totalDisputed ?? '—'
            }}
          </p>
          <p class="mt-1 text-xs text-slate-500">Includes resolved disputes</p>
        </article>
      </div>

      <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-bold text-slate-900">Moderation activity</h2>
            <p class="mt-1 text-xs text-slate-500">
              Administrative actions recorded for gigs.
            </p>
          </div>
          <button
            type="button"
            :disabled="complianceStore.activityLoading"
            @click="changePage(currentPage)"
            class="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw
              :class="[
                'h-3.5 w-3.5',
                complianceStore.activityLoading ? 'animate-spin' : '',
              ]"
            />
            Refresh activity
          </button>
        </div>

        <div
          v-if="complianceStore.activityError"
          role="alert"
          class="flex flex-col gap-3 p-6 text-center sm:flex-row sm:items-center sm:justify-center"
        >
          <p class="text-sm text-red-700">{{ complianceStore.activityError }}</p>
          <button
            type="button"
            :disabled="complianceStore.activityLoading"
            @click="changePage(currentPage)"
            class="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Retry
          </button>
        </div>

        <div
          v-else-if="complianceStore.activityLoading && !complianceStore.activity"
          role="status"
          class="p-10 text-center text-sm text-slate-500"
        >
          Loading moderation activity…
        </div>

        <div
          v-else-if="!complianceStore.activity?.items.length"
          class="p-10 text-center"
        >
          <ClipboardList class="mx-auto h-8 w-8 text-slate-300" />
          <p class="mt-3 font-semibold text-slate-700">No activity recorded yet</p>
          <p class="mt-1 text-sm text-slate-500">
            Gig flagging and dispute actions will appear here.
          </p>
        </div>

        <template v-else>
          <div
            v-if="complianceStore.activityLoading"
            role="status"
            class="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500"
          >
            Updating activity…
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[860px] text-left text-sm">
              <thead class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" class="px-4 py-3">Timestamp</th>
                  <th scope="col" class="px-4 py-3">Admin / actor</th>
                  <th scope="col" class="px-4 py-3">Gig</th>
                  <th scope="col" class="px-4 py-3">Action</th>
                  <th scope="col" class="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr
                  v-for="entry in complianceStore.activity.items"
                  :key="entry.id"
                  class="align-top text-slate-700"
                >
                  <td class="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {{ formatTimestamp(entry.createdAt) }}
                  </td>
                  <td class="px-4 py-3">
                    <p class="font-medium text-slate-900">
                      {{ entry.admin.fullName || 'Admin' }}
                    </p>
                    <p class="mt-1 break-all text-xs text-slate-500">
                      {{ entry.admin.id }}
                    </p>
                  </td>
                  <td class="max-w-64 px-4 py-3">
                    <p class="font-medium text-slate-900">
                      {{ entry.gig.title || 'Gig' }}
                    </p>
                    <p class="mt-1 break-all text-xs text-slate-500">
                      {{ entry.gig.id }}
                    </p>
                  </td>
                  <td class="whitespace-nowrap px-4 py-3">
                    <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {{ formatAction(entry.action) }}
                    </span>
                  </td>
                  <td class="max-w-sm whitespace-pre-wrap break-words px-4 py-3 text-xs leading-5 text-slate-600">
                    {{ formatDetails(entry.details) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-xs text-slate-500">
              {{ complianceStore.activity.total }} records · Page
              {{ complianceStore.activity.page }} of {{ totalPages }}
            </p>
            <div class="flex items-center gap-2">
              <button
                type="button"
                :disabled="currentPage <= 1 || complianceStore.activityLoading"
                @click="changePage(currentPage - 1)"
                class="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft class="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                :disabled="currentPage >= totalPages || complianceStore.activityLoading"
                @click="changePage(currentPage + 1)"
                class="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
                <ChevronRight class="h-4 w-4" />
              </button>
            </div>
          </div>
        </template>
      </section>

      <p
        v-if="complianceStore.report"
        class="text-right text-xs text-slate-500"
      >
        Report generated {{ formatTimestamp(complianceStore.report.generatedAt) }}
      </p>
    </section>
  </AppLayout>
</template>
