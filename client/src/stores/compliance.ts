import { defineStore } from 'pinia';
import { ref } from 'vue';
import { isAxiosError } from 'axios';
import apiClient from '../api/client';

export interface ComplianceReport {
  totalCreated: number;
  totalCompleted: number;
  totalDisputed: number;
  generatedAt: string;
}

export interface GigActivity {
  id: string;
  admin: {
    id: string;
    fullName: string;
  };
  gig: {
    id: string;
    title: string;
  };
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface PaginatedGigActivity {
  items: GigActivity[];
  total: number;
  page: number;
  limit: number;
}

interface ApiEnvelope<T> {
  data: T;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    const responseData = error.response?.data as
      | { message?: unknown }
      | undefined;
    if (typeof responseData?.message === 'string') {
      return responseData.message;
    }
    return error.message || fallback;
  }

  return error instanceof Error ? error.message : fallback;
}

export const useComplianceStore = defineStore('compliance', () => {
  const report = ref<ComplianceReport | null>(null);
  const activity = ref<PaginatedGigActivity | null>(null);
  const reportLoading = ref(false);
  const activityLoading = ref(false);
  const exportLoading = ref(false);
  const reportError = ref<string | null>(null);
  const activityError = ref<string | null>(null);
  const exportError = ref<string | null>(null);

  async function fetchReport() {
    reportLoading.value = true;
    reportError.value = null;
    try {
      const response = await apiClient.get<ApiEnvelope<ComplianceReport>>(
        '/gigs/admin/compliance-report',
      );
      report.value = response.data.data;
    } catch (error) {
      reportError.value = getErrorMessage(
        error,
        'Could not load the compliance report.',
      );
    } finally {
      reportLoading.value = false;
    }
  }

  async function fetchActivity(page = 1, limit = 20) {
    activityLoading.value = true;
    activityError.value = null;
    try {
      const response = await apiClient.get<ApiEnvelope<PaginatedGigActivity>>(
        '/gigs/admin/activity',
        { params: { page, limit } },
      );
      activity.value = response.data.data;
    } catch (error) {
      activityError.value = getErrorMessage(
        error,
        'Could not load gig moderation activity.',
      );
    } finally {
      activityLoading.value = false;
    }
  }

  async function exportCsv() {
    exportLoading.value = true;
    exportError.value = null;
    try {
      const response = await apiClient.get<Blob>(
        '/gigs/admin/compliance-report/export',
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'gig-compliance-report.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      exportError.value = getErrorMessage(
        error,
        'Could not export the compliance report.',
      );
    } finally {
      exportLoading.value = false;
    }
  }

  return {
    report,
    activity,
    reportLoading,
    activityLoading,
    exportLoading,
    reportError,
    activityError,
    exportError,
    fetchReport,
    fetchActivity,
    exportCsv,
  };
});
