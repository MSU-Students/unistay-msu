<script setup lang="ts">
import { computed, ref } from 'vue';
import AppLayout from '../components/layout/AppLayout.vue';
import DisputeDetailsPanel from '../components/gig-review/DisputeDetailsPanel.vue';
import GigDisputeList from '../components/gig-review/GigDisputeList.vue';
import GigInteractionTimeline from '../components/gig-review/GigInteractionTimeline.vue';

interface SampleAction {
  id: string;
  actor: string;
  actionDescription: string;
  timestamp: string;
}

interface SampleDispute {
  id: string;
  gigId: string;
  gigTitle: string;
  reporter: string;
  involvedUser: string;
  description: string;
  status: string;
  resolution: string | null;
  actionHistory: SampleAction[];
}

interface SampleInteraction {
  id: string;
  gigId: string;
  actor: string;
  description: string;
  timestamp: string;
}

const temporarySampleDisputes: SampleDispute[] = [
  {
    id: 'DISPUTE-DEMO-001',
    gigId: 'GIG-DEMO-041',
    gigTitle: 'Move-in boxes to East Hall',
    reporter: 'Maya Santos',
    involvedUser: 'Jordan Lee',
    description:
      'The delivery was marked complete, but two boxes were not left at the agreed location.',
    status: 'in_review',
    resolution: null,
    actionHistory: [
      {
        id: 'ACTION-DEMO-001',
        actor: 'Maya Santos',
        actionDescription: 'Submitted the dispute.',
        timestamp: '2026-12-16T08:30:00Z',
      },
      {
        id: 'ACTION-DEMO-002',
        actor: 'University Admin',
        actionDescription: 'Started reviewing the reported delivery issue.',
        timestamp: '2026-12-16T10:15:00Z',
      },
    ],
  },
  {
    id: 'DISPUTE-DEMO-002',
    gigId: 'GIG-DEMO-038',
    gigTitle: 'Introductory Biology tutoring',
    reporter: 'Jordan Lee',
    involvedUser: 'Maya Santos',
    description:
      'The scheduled tutoring session was cancelled shortly before it was due to begin.',
    status: 'resolved',
    resolution: 'Both users agreed to reschedule the session.',
    actionHistory: [
      {
        id: 'ACTION-DEMO-003',
        actor: 'Jordan Lee',
        actionDescription: 'Submitted the dispute.',
        timestamp: '2026-12-12T14:00:00Z',
      },
      {
        id: 'ACTION-DEMO-004',
        actor: 'University Admin',
        actionDescription: 'Recorded the agreed resolution.',
        timestamp: '2026-12-13T09:45:00Z',
      },
    ],
  },
];

const temporarySampleInteractions: SampleInteraction[] = [
  {
    id: 'INTERACTION-DEMO-001',
    gigId: 'GIG-DEMO-041',
    actor: 'Maya Santos',
    description: 'Posted the gig request and delivery instructions.',
    timestamp: '2026-12-14T07:10:00Z',
  },
  {
    id: 'INTERACTION-DEMO-002',
    gigId: 'GIG-DEMO-041',
    actor: 'Jordan Lee',
    description: 'Applied for the gig with a delivery estimate.',
    timestamp: '2026-12-14T08:05:00Z',
  },
  {
    id: 'INTERACTION-DEMO-003',
    gigId: 'GIG-DEMO-041',
    actor: 'Maya Santos',
    description: 'Added a note confirming the East Hall drop-off point.',
    timestamp: '2026-12-14T08:20:00Z',
  },
  {
    id: 'INTERACTION-DEMO-004',
    gigId: 'GIG-DEMO-041',
    actor: 'Jordan Lee',
    description: 'Marked the gig as complete.',
    timestamp: '2026-12-14T11:35:00Z',
  },
  {
    id: 'INTERACTION-DEMO-005',
    gigId: 'GIG-DEMO-038',
    actor: 'Jordan Lee',
    description: 'Posted the tutoring gig.',
    timestamp: '2026-12-10T12:00:00Z',
  },
  {
    id: 'INTERACTION-DEMO-006',
    gigId: 'GIG-DEMO-038',
    actor: 'Maya Santos',
    description: 'Applied to provide tutoring.',
    timestamp: '2026-12-10T12:25:00Z',
  },
];

const selectedDisputeId = ref<string | null>(
  temporarySampleDisputes[0]?.id ?? null,
);

const selectedDispute = computed(
  () =>
    temporarySampleDisputes.find(
      (dispute) => dispute.id === selectedDisputeId.value,
    ) ?? null,
);

const selectedGigInteractions = computed(() => {
  if (!selectedDispute.value) return [];

  return temporarySampleInteractions.filter(
    (interaction) => interaction.gigId === selectedDispute.value?.gigId,
  );
});
</script>

<template>
  <AppLayout>
    <div class="space-y-6">
      <header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-msu-maroon">
            University Admin · Prototype
          </p>
          <h1 class="mt-1 text-2xl font-bold text-slate-900">
            Gig Review
          </h1>
          <p class="mt-1 max-w-3xl text-sm text-slate-600">
            Review gig disputes and the interaction history associated with each gig.
          </p>
        </div>
        <span class="w-fit rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          Temporary sample data
        </span>
      </header>

      <section aria-labelledby="gig-disputes-heading">
        <div class="mb-3">
          <h2 id="gig-disputes-heading" class="text-lg font-bold text-slate-900">
            Gig Dispute List
          </h2>
          <p class="mt-1 text-sm text-slate-500">
            Select a dispute to review its details and the related gig timeline.
          </p>
        </div>
        <GigDisputeList
          :disputes="temporarySampleDisputes"
          :selected-dispute-id="selectedDisputeId"
          @select="selectedDisputeId = $event"
        />
      </section>

      <div class="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="dispute-details-heading">
          <h2 id="dispute-details-heading" class="mb-3 text-lg font-bold text-slate-900">
            Dispute Details
          </h2>
          <DisputeDetailsPanel :dispute="selectedDispute" />
        </section>

        <section aria-labelledby="interaction-history-heading">
          <h2 id="interaction-history-heading" class="mb-3 text-lg font-bold text-slate-900">
            Gig Interaction History
          </h2>
          <GigInteractionTimeline :events="selectedGigInteractions" />
        </section>
      </div>
    </div>
  </AppLayout>
</template>
