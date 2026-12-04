import { defineStore } from 'pinia';
import { ref } from 'vue';
import apiClient from '../api/client';
import type { GigDispute } from '../types';

export type DisputeAction = 'respond' | 'escalate' | 'resolve' | 'close';

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error.response;
    if (
      typeof response === 'object' &&
      response !== null &&
      'data' in response &&
      typeof response.data === 'object' &&
      response.data !== null &&
      'message' in response.data
    ) {
      const { message } = response.data;
      if (typeof message === 'string') return message;
      if (Array.isArray(message)) return message.join(', ');
    }
  }

  return error instanceof Error ? error.message : fallback;
}

export const useDisputesStore = defineStore('disputes', () => {
  const disputes = ref<GigDispute[]>([]);
  const selectedDispute = ref<GigDispute | null>(null);
  const loading = ref(false);
  const detailLoading = ref(false);
  const actionLoading = ref(false);
  const error = ref<string | null>(null);
  const detailError = ref<string | null>(null);

  async function fetchDisputes() {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.get('/disputes');
      disputes.value = response.data.data;
    } catch (requestError) {
      error.value = getErrorMessage(requestError, 'Could not load disputes.');
    } finally {
      loading.value = false;
    }
  }

  async function fetchDispute(id: string) {
    detailLoading.value = true;
    detailError.value = null;
    selectedDispute.value = null;

    try {
      const response = await apiClient.get(`/disputes/${id}`);
      selectedDispute.value = response.data.data;
    } catch (requestError) {
      detailError.value = getErrorMessage(requestError, 'Could not load dispute details.');
    } finally {
      detailLoading.value = false;
    }
  }

  async function applyAction(id: string, action: DisputeAction, message: string) {
    actionLoading.value = true;
    error.value = null;

    const endpoint = action === 'respond' ? 'respond' : action;
    const payload = action === 'resolve'
      ? { resolution: message }
      : { message };

    try {
      const response = await apiClient.patch(`/disputes/${id}/${endpoint}`, payload);
      const updatedDispute: GigDispute = response.data.data;
      selectedDispute.value = updatedDispute;
      disputes.value = disputes.value.map(dispute =>
        dispute.id === updatedDispute.id
          ? { ...dispute, ...updatedDispute }
          : dispute,
      );
      return updatedDispute;
    } catch (requestError) {
      error.value = getErrorMessage(requestError, 'Could not save this dispute action.');
      throw requestError;
    } finally {
      actionLoading.value = false;
    }
  }

  return {
    disputes,
    selectedDispute,
    loading,
    detailLoading,
    actionLoading,
    error,
    detailError,
    fetchDisputes,
    fetchDispute,
    applyAction,
  };
});
