<script setup lang="ts">
import { ref, onMounted } from 'vue';
import AppLayout from '../components/layout/AppLayout.vue';
import { useGigsStore } from '../stores/gigs';
import { useAuthStore } from '../stores/auth';
import { GigFlagReason } from '../types';
import { Briefcase, Plus, MapPin, Flag } from 'lucide-vue-next';

const gigsStore = useGigsStore();
const authStore = useAuthStore();

const showPostModal = ref(false);
const showFlagModal = ref(false);
const selectedGigId = ref<string | null>(null);
const flagReason = ref<GigFlagReason | ''>('');
const flagDetails = ref('');
const flagSubmitting = ref(false);
const flagError = ref<string | null>(null);
const adminIndicatorError = ref<string | null>(null);
const flaggedGigIds = ref<string[]>([]);
const title = ref('');
const description = ref('');
const category = ref('Delivery & Errands');
const compensation = ref(150);
const locationNote = ref('Commercial Center to Dorm 2');
const feedback = ref<string | null>(null);

const flagReasons: GigFlagReason[] = [
  'Policy Violation',
  'Suspicious / Scam',
  'Inappropriate Content',
  'Safety Concern',
  'Spam / Duplicate',
  'Pricing / Fee Issue',
  'Other',
];

onMounted(async () => {
  await gigsStore.fetchGigs();
  if (authStore.isAdmin) {
    try {
      const flags = await gigsStore.fetchFlagQueue();
      flaggedGigIds.value = [...new Set(flags.map((flag) => flag.gig.id))];
    } catch {
      adminIndicatorError.value = 'Admin flag indicators are unavailable. The gig board is still usable.';
    }
  }
});

async function handlePostGig() {
  if (!title.value || !description.value) return;
  await gigsStore.createGig({
    title: title.value,
    description: description.value,
    category: category.value,
    compensationAmount: compensation.value,
    locationNote: locationNote.value,
  });
  showPostModal.value = false;
  title.value = '';
  description.value = '';
  feedback.value = 'Gig posted on the MSU student marketplace!';
}

async function handleApply(gigId: string) {
  const res = await gigsStore.applyForGig(gigId, 'Available right away to fulfill this errand.');
  feedback.value = res.online
    ? 'Application submitted to the gig poster.'
    : res.message || 'Application queued offline in Dexie.';
}

function openFlagModal(gigId: string) {
  selectedGigId.value = gigId;
  flagReason.value = '';
  flagDetails.value = '';
  flagError.value = null;
  showFlagModal.value = true;
}

async function submitFlag() {
  if (!selectedGigId.value || !flagReason.value) {
    flagError.value = 'Select a reason before submitting.';
    return;
  }
  if (flagReason.value === 'Other' && !flagDetails.value.trim()) {
    flagError.value = 'Please add brief details when selecting Other.';
    return;
  }

  flagSubmitting.value = true;
  flagError.value = null;
  try {
    const result = await gigsStore.createFlag(
      selectedGigId.value,
      flagReason.value,
      flagDetails.value.trim() || undefined,
    );
    feedback.value = result.alreadyFlagged
      ? 'You have already flagged this gig. It is awaiting review.'
      : 'Gig flagged successfully and sent for review.';
    showFlagModal.value = false;
    if (authStore.isAdmin && !flaggedGigIds.value.includes(selectedGigId.value)) {
      flaggedGigIds.value.push(selectedGigId.value);
    }
  } catch (error) {
    const responseMessage = (
      error as { response?: { data?: { error?: { message?: string } } } }
    ).response?.data?.error?.message;
    flagError.value = responseMessage || 'Unable to flag this gig. Please try again.';
  } finally {
    flagSubmitting.value = false;
  }
}
</script>

<template>
  <AppLayout>
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Student Gig Board</h1>
          <p class="text-xs text-slate-600">Micro-jobs engine connecting dorm residents with small errands and tasks to support the student economy.</p>
        </div>

        <button
          @click="showPostModal = !showPostModal"
          class="bg-msu-maroon hover:bg-msu-darkmaroon text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center space-x-1.5 transition-colors"
        >
          <Plus class="w-4 h-4" />
          <span>Post a Micro-Job</span>
        </button>
      </div>

      <div v-if="feedback" class="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center justify-between">
        <span>{{ feedback }}</span>
        <button @click="feedback = null" class="font-bold underline">Dismiss</button>
      </div>
      <div v-if="adminIndicatorError" role="alert" class="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg">
        {{ adminIndicatorError }}
      </div>

      <!-- Post Gig Modal -->
      <div v-if="showPostModal" class="bg-white p-6 rounded-xl border border-slate-200 shadow-md space-y-4">
        <h2 class="font-bold text-sm text-slate-900">Create Help-Wanted Ad</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div class="sm:col-span-2">
            <label class="block font-medium text-slate-700 mb-1">Gig Title</label>
            <input
              v-model="title"
              placeholder="e.g. Laundry drop-off / CNSM library book return"
              class="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-msu-maroon"
            />
          </div>

          <div>
            <label class="block font-medium text-slate-700 mb-1">Category</label>
            <select
              v-model="category"
              class="w-full px-3 py-2 border border-slate-300 rounded bg-white focus:outline-none"
            >
              <option value="Delivery & Errands">Delivery & Errands</option>
              <option value="Laundry Assistance">Laundry Assistance</option>
              <option value="Academic Tutoring">Academic Tutoring</option>
              <option value="Room Cleaning">Room Cleaning</option>
            </select>
          </div>

          <div>
            <label class="block font-medium text-slate-700 mb-1">Compensation (₱)</label>
            <input
              v-model.number="compensation"
              type="number"
              class="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="block font-medium text-slate-700 mb-1">Description & Requirements</label>
            <textarea
              v-model="description"
              rows="3"
              placeholder="Details of task..."
              class="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none"
            ></textarea>
          </div>
        </div>

        <div class="flex items-center justify-end space-x-3 pt-2">
          <button @click="showPostModal = false" class="text-xs text-slate-600 px-3 py-1.5 hover:bg-slate-100 rounded">Cancel</button>
          <button @click="handlePostGig" class="bg-msu-maroon text-white text-xs font-semibold px-4 py-2 rounded-lg">Post Gig</button>
        </div>
      </div>

      <!-- Gigs Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-if="gigsStore.loading" class="col-span-full bg-white p-8 text-center text-slate-500 text-xs rounded-xl border">
          Loading gigs…
        </div>
        <div v-else-if="gigsStore.gigs.length === 0" class="col-span-full bg-white p-8 text-center text-slate-400 text-xs rounded-xl border">
          No open student gigs currently available.
        </div>

        <div
          v-for="gig in gigsStore.gigs"
          :key="gig.id"
          class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between"
        >
          <div>
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                {{ gig.category }}
              </span>
              <span class="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                ₱{{ gig.compensationAmount }}
              </span>
            </div>

            <span
              v-if="authStore.isAdmin && flaggedGigIds.includes(gig.id)"
              class="inline-flex items-center gap-1 mt-2 rounded bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-800"
            >
              <Flag class="h-3 w-3" /> Flagged for review
            </span>
            <h3 class="font-bold text-slate-900 text-sm mt-2">{{ gig.title }}</h3>
            <p class="text-xs text-slate-600 mt-1 line-clamp-3">{{ gig.description }}</p>

            <div v-if="gig.locationNote" class="flex items-center text-[11px] text-slate-500 mt-2">
              <MapPin class="w-3.5 h-3.5 mr-1 text-slate-400" />
              <span>{{ gig.locationNote }}</span>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span class="text-[11px] text-slate-400">
              Posted {{ new Date(gig.createdAt).toLocaleDateString() }}
            </span>
            <div class="flex items-center gap-2">
              <button
                @click="openFlagModal(gig.id)"
                class="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Flag class="h-3.5 w-3.5" /> Flag
              </button>
              <button
                v-if="gig.status === 'open'"
                @click="handleApply(gig.id)"
                class="bg-msu-maroon hover:bg-msu-darkmaroon text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              >
                Accept Gig
              </button>
              <span v-else class="text-xs font-semibold uppercase text-slate-400">{{ gig.status }}</span>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="showFlagModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="flag-gig-title"
      >
        <form @submit.prevent="submitFlag" class="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl">
          <div>
            <h2 id="flag-gig-title" class="text-lg font-bold text-slate-900">Flag this gig</h2>
            <p class="mt-1 text-sm text-slate-600">Choose the closest reason. Reports are reviewed by the university.</p>
          </div>
          <div>
            <label for="flag-reason" class="mb-1 block text-sm font-medium text-slate-700">Reason</label>
            <select
              id="flag-reason"
              v-model="flagReason"
              required
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="" disabled>Select a reason</option>
              <option v-for="reason in flagReasons" :key="reason" :value="reason">{{ reason }}</option>
            </select>
          </div>
          <div>
            <label for="flag-details" class="mb-1 block text-sm font-medium text-slate-700">
              Notes {{ flagReason === 'Other' ? '(required)' : '(optional)' }}
            </label>
            <textarea
              id="flag-details"
              v-model="flagDetails"
              rows="3"
              maxlength="1000"
              :required="flagReason === 'Other'"
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Share brief context to help the review."
            />
          </div>
          <p v-if="flagError" role="alert" class="rounded bg-rose-50 p-2 text-sm text-rose-700">{{ flagError }}</p>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              @click="showFlagModal = false"
              class="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >Cancel</button>
            <button
              type="submit"
              :disabled="flagSubmitting"
              class="rounded-lg bg-msu-maroon px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >{{ flagSubmitting ? 'Submitting…' : 'Submit flag' }}</button>
          </div>
        </form>
      </div>
    </div>
  </AppLayout>
</template>
