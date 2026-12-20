<script setup lang="ts">
import axios from 'axios';
import { computed, onMounted, ref, watch } from 'vue';
import AppLayout from '../components/layout/AppLayout.vue';
import apiClient from '../api/client';
import { BarChart3, CalendarDays, RefreshCw } from 'lucide-vue-next';

type Period = 'week' | 'month' | 'custom';
interface CategoryCount {
  category: string;
  count: number;
}
interface ActivityMetrics {
  total: number;
  categories: CategoryCount[];
  filters: { startDate: string; endDate: string };
}

const period = ref<Period>('week');
const startDate = ref('');
const endDate = ref('');
const metrics = ref<ActivityMetrics | null>(null);
const loading = ref(false);
const errorMessage = ref('');
const rangeError = ref('');
let requestId = 0;

const maxCount = computed(() =>
  Math.max(1, ...(metrics.value?.categories.map((item) => item.count) ?? [1])),
);
const canLoadCustomRange = computed(
  () => Boolean(startDate.value && endDate.value && !rangeError.value),
);

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function setPreset(nextPeriod: Exclude<Period, 'custom'>) {
  period.value = nextPeriod;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  if (nextPeriod === 'week') {
    start.setDate(start.getDate() - 6);
  } else {
    start.setDate(start.getDate() - 29);
  }

  startDate.value = formatDate(start);
  endDate.value = formatDate(today);
}

async function loadMetrics() {
  if (!startDate.value || !endDate.value || rangeError.value) return;

  const currentRequestId = ++requestId;
  loading.value = true;
  errorMessage.value = '';
  metrics.value = null;

  try {
    const response = await apiClient.get('/gigs/admin/activity-metrics', {
      params: { startDate: startDate.value, endDate: endDate.value },
    });
    if (currentRequestId === requestId) {
      metrics.value = response.data.data;
    }
  } catch (error: unknown) {
    if (currentRequestId === requestId) {
      const responseMessage = axios.isAxiosError(error)
        ? error.response?.data?.message
        : undefined;
      errorMessage.value = Array.isArray(responseMessage)
        ? responseMessage.join(', ')
        : responseMessage || 'Unable to load gig activity metrics. Please try again.';
    }
  } finally {
    if (currentRequestId === requestId) loading.value = false;
  }
}

watch([startDate, endDate], () => {
  rangeError.value =
    startDate.value && endDate.value && endDate.value < startDate.value
      ? 'End date must be on or after the start date.'
      : '';
  if (period.value === 'custom' && canLoadCustomRange.value) {
    void loadMetrics();
  } else if (period.value === 'custom') {
    requestId += 1;
    loading.value = false;
    metrics.value = null;
    errorMessage.value = '';
  }
});

function selectPeriod(nextPeriod: Period) {
  if (nextPeriod === 'custom') {
    period.value = 'custom';
    startDate.value = '';
    endDate.value = '';
    metrics.value = null;
    errorMessage.value = '';
    requestId += 1;
    loading.value = false;
    return;
  }
  setPreset(nextPeriod);
  void loadMetrics();
}

onMounted(() => {
  setPreset('week');
  void loadMetrics();
});
</script>

<template>
  <AppLayout>
    <div class="space-y-6">
      <header>
        <p class="text-xs font-bold uppercase tracking-[0.16em] text-msu-maroon">University Admin</p>
        <h1 class="mt-1 text-2xl font-bold text-slate-900">Gig Activity Metrics</h1>
        <p class="mt-1 text-sm text-slate-600">Review gig volume by category for a selected time period.</p>
      </header>

      <section class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div class="mb-3 flex items-center gap-2">
          <CalendarDays class="h-4 w-4 text-slate-500" />
          <h2 class="text-sm font-bold text-slate-900">Time period</h2>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="option in [{ key: 'week', label: 'Last 7 days' }, { key: 'month', label: 'Last 30 days' }, { key: 'custom', label: 'Custom range' }]"
            :key="option.key"
            type="button"
            @click="selectPeriod(option.key as Period)"
            :class="period === option.key ? 'bg-msu-maroon text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
            class="rounded-lg px-4 py-2 text-xs font-semibold"
          >
            {{ option.label }}
          </button>
        </div>

        <div v-if="period === 'custom'" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="text-xs font-semibold text-slate-600">
            Start date
            <input v-model="startDate" type="date" :max="endDate || undefined" class="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800" />
          </label>
          <label class="text-xs font-semibold text-slate-600">
            End date
            <input v-model="endDate" type="date" :min="startDate || undefined" class="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800" />
          </label>
          <p v-if="rangeError" class="text-xs text-red-700 sm:col-span-2" role="alert">{{ rangeError }}</p>
          <p v-else-if="!canLoadCustomRange" class="text-xs text-slate-500 sm:col-span-2">Choose both dates to view metrics.</p>
        </div>
      </section>

      <div v-if="errorMessage" class="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
        {{ errorMessage }}
        <button type="button" class="ml-2 font-semibold underline" @click="loadMetrics">Retry</button>
      </div>

      <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Gigs by category</h2>
            <p class="mt-1 text-xs text-slate-500">{{ startDate }} – {{ endDate }}</p>
          </div>
          <button type="button" @click="loadMetrics" :disabled="loading || !canLoadCustomRange" class="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
            <RefreshCw class="h-4 w-4" :class="loading ? 'animate-spin' : ''" /> Refresh
          </button>
        </div>

        <div v-if="loading" class="py-12 text-center text-sm text-slate-500" role="status">Loading gig activity metrics…</div>
        <div v-else-if="metrics && metrics.total === 0" class="py-12 text-center">
          <BarChart3 class="mx-auto h-8 w-8 text-slate-300" />
          <p class="mt-3 text-sm font-semibold text-slate-700">No gigs in this period</p>
          <p class="mt-1 text-xs text-slate-500">Try another date range to see category activity.</p>
        </div>
        <template v-else-if="metrics">
          <div class="space-y-4" aria-label="Gig count bar chart">
            <div v-for="item in metrics.categories" :key="item.category">
              <div class="mb-1 flex items-center justify-between gap-3 text-xs">
                <span class="font-medium text-slate-700">{{ item.category }}</span>
                <span class="font-bold tabular-nums text-slate-900">{{ item.count }}</span>
              </div>
              <div class="h-3 overflow-hidden rounded-full bg-slate-100">
                <div class="h-full rounded-full bg-msu-maroon" :style="{ width: `${item.count / maxCount * 100}%` }"></div>
              </div>
            </div>
          </div>

          <div class="mt-6 overflow-x-auto rounded-lg border border-slate-200">
            <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
              <caption class="sr-only">Gig count summary by category</caption>
              <thead class="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr><th scope="col" class="px-4 py-3">Category</th><th scope="col" class="px-4 py-3 text-right">Gig count</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="item in metrics.categories" :key="item.category">
                  <th scope="row" class="px-4 py-3 font-medium text-slate-700">{{ item.category }}</th>
                  <td class="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{{ item.count }}</td>
                </tr>
              </tbody>
              <tfoot class="bg-slate-50">
                <tr><th scope="row" class="px-4 py-3 text-left font-bold text-slate-900">Total gigs</th><td class="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{{ metrics.total }}</td></tr>
              </tfoot>
            </table>
          </div>
        </template>
      </section>
    </div>
  </AppLayout>
</template>
