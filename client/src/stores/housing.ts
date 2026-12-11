import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  Application,
  ApplicationStatus,
  HousingApplicationReport,
  HousingApplicationReportFilters,
  HousingApplicationReportItem,
  Property,
  StudentResidence,
} from '../types';
import apiClient from '../api/client';
import { db } from '../db';

export const useHousingStore = defineStore('housing', () => {
  const properties = ref<Property[]>([]);
  const applications = ref<Application[]>([]);
  const residence = ref<StudentResidence | null>(null);
  const loading = ref<boolean>(false);
  const applicationsLoading = ref<boolean>(false);
  const applicationsError = ref<string | null>(null);
  const adminApplicationReport = ref<HousingApplicationReport | null>(null);
  const adminReportLoading = ref<boolean>(false);
  const adminReportError = ref<string | null>(null);
  const selectedProperty = ref<Property | null>(null);

  async function fetchProperties(filter?: { type?: string; maxPrice?: number }) {
    loading.value = true;
    try {
      const res = await apiClient.get('/housing/properties', { params: filter });
      properties.value = res.data.data;
      // Cache in Dexie for offline lookup
      await db.properties.clear();
      await db.properties.bulkPut(properties.value);
    } catch (err) {
      console.warn('[HousingStore] API unreachable, loading properties from Dexie offline cache...');
      properties.value = await db.properties.toArray();
      if (properties.value.length === 0) {
        properties.value = [
          {
            id: 'prop-1',
            name: 'MSU Alumni Dormitory',
            type: 'institutional_dorm',
            address: '4th Street, MSU Main Campus',
            minMonthlyRate: 1500,
            maxMonthlyRate: 2500,
            isAccredited: true,
            description: 'Institutional dorm near CNSM and College of Law.',
            amenities: ['Wi-Fi', 'Study Hall', 'CCTV', 'Water Tank'],
          },
          {
            id: 'prop-2',
            name: 'Khadijah Ladies Hall',
            type: 'institutional_dorm',
            address: 'Commercial Center Road, MSU Campus',
            minMonthlyRate: 1800,
            maxMonthlyRate: 2800,
            isAccredited: true,
            description: 'Institutional female residence hall near University Mosque.',
            amenities: ['24/7 Security', 'Study Area', 'Wi-Fi'],
          },
          {
            id: 'prop-3',
            name: 'Mindanao Hall Dormitory',
            type: 'institutional_dorm',
            address: 'University Heights, MSU Marawi',
            minMonthlyRate: 1400,
            maxMonthlyRate: 2200,
            isAccredited: true,
            description: 'Institutional male residence hall.',
            amenities: ['Basketball Court', 'Water Tank', 'Wi-Fi'],
          },
        ];
      }
    } finally {
      loading.value = false;
    }
  }

  async function fetchPropertyById(id: string) {
    loading.value = true;
    try {
      const res = await apiClient.get(`/housing/properties/${id}`);
      selectedProperty.value = res.data.data;
    } catch (err) {
      selectedProperty.value = (await db.properties.get(id)) || null;
    } finally {
      loading.value = false;
    }
  }

  async function submitApplication(propertyId: string, remarks?: string) {
    const res = await apiClient.post('/housing/applications', { propertyId, remarks });
    return res.data.data;
  }

  async function fetchMyApplications() {
    applicationsLoading.value = true;
    applicationsError.value = null;
    try {
      const res = await apiClient.get('/housing/my-applications');
      applications.value = res.data.data;
    } catch (err) {
      applicationsError.value =
        err instanceof Error ? err.message : 'Unable to load your applications. Please try again.';
    } finally {
      applicationsLoading.value = false;
    }
  }

  async function fetchAdminApplicationReport(filters: HousingApplicationReportFilters = {}) {
    adminReportLoading.value = true;
    adminReportError.value = null;
    try {
      const res = await apiClient.get('/housing/admin/application-report', { params: filters });
      adminApplicationReport.value = res.data.data;
        } catch (err) {
      adminReportError.value =
        err instanceof Error ? err.message : 'Unable to load housing application report.';
      adminApplicationReport.value = null;
    } finally {
      adminReportLoading.value = false;
    }
  }

  async function updateApplicationStatus(
    id: string,
    status: ApplicationStatus,
    filters: HousingApplicationReportFilters = {},
  ) {
     const res = await apiClient.patch(`/housing/applications/${id}/status`, { status });
    await fetchAdminApplicationReport(filters);
    return res.data.data;
  }

  async function updateApplicationCompliance(
    id: string,
    data: {
      policyException: boolean;
      policyExceptionReason?: string;
      escalated: boolean;
      escalationReason?: string;
    },
    filters: HousingApplicationReportFilters = {},
  ) {
     const res = await apiClient.patch(`/housing/applications/${id}/compliance`, data);
      await fetchAdminApplicationReport(filters);
      return res.data.data;
  }

  async function fetchMyResidence(): Promise<StudentResidence | null> {
    try {
      const res = await apiClient.get('/housing/my-residence');
      if (res.data?.data) {
        residence.value = res.data.data;
        return res.data.data;
      }
    } catch (err) {
      console.warn('[HousingStore] Unable to fetch student residence online');
    }
    return residence.value;
  }
  async function fetchApplicationsForReview() {
    applicationsLoading.value = true;
    applicationsError.value = null;

    try {
      const res = await apiClient.get('/housing/applications/review');
      applications.value = res.data.data;
    } catch (err) {
      applicationsError.value = 'Unable to load applications. Please try again.';
      console.warn('[HousingStore] Unable to fetch applications for review', err);
    } finally {
      applicationsLoading.value = false;
    }
  }

  return {
    properties,
    applications,
    residence,
    loading,
    applicationsLoading,
    applicationsError,
    adminApplicationReport,
    adminReportLoading,
    adminReportError,
    selectedProperty,
    fetchProperties,
    fetchPropertyById,
    submitApplication,
    fetchMyApplications,
    fetchAdminApplicationReport,
    updateApplicationStatus,
    updateApplicationCompliance,
    fetchMyResidence,
    fetchApplicationsForReview,
  };
});

