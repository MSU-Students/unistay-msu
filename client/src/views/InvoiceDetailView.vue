<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import AppLayout from '../components/layout/AppLayout.vue';
import { useBillingStore } from '../stores/billing';
import type { Invoice } from '../types';

const route = useRoute();
const billingStore = useBillingStore();

const invoice = ref<Invoice | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

const outstandingBalance = computed(() =>
  invoice.value
    ? Math.max(
        0,
        Number(invoice.value.totalAmount) - Number(invoice.value.paidAmount),
      )
    : 0,
);

function formatMoney(value: number | string) {
  return Number(value).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string | Date) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString('en-PH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
}

onMounted(async () => {
  try {
    const id = route.params.id;
    const invoiceId = Array.isArray(id) ? id[0] : id;

    if (!invoiceId) {
      throw new Error('No invoice ID was provided.');
    }

    invoice.value = await billingStore.fetchInvoiceById(invoiceId);
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : 'Unable to load bill details.';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <AppLayout>
    <main class="mx-auto max-w-4xl space-y-6">
      <router-link
        :to="{ name: 'billing', query: route.query }"
        class="inline-flex rounded text-sm font-semibold text-msu-maroon hover:underline focus:outline-none focus:ring-2 focus:ring-msu-maroon"
      >
        ← Back to bills
      </router-link>

      <p v-if="loading" role="status" class="rounded-lg bg-white p-6 text-slate-600">
        Loading bill details…
      </p>

      <p
        v-else-if="error"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800"
      >
        {{ error }}
      </p>

      <section
        v-else-if="invoice"
        class="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
      >
        <header class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold text-slate-900">
              Bill {{ invoice.invoiceNumber }}
            </h1>
            <p class="mt-1 text-slate-600">
              {{ invoice.property?.name }} · Unit
              {{ invoice.unit?.roomNumber || '—' }}
            </p>
          </div>

          <span
            class="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold capitalize text-slate-800"
          >
            {{ invoice.status.replace('_', ' ') }}
          </span>
        </header>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <section class="rounded-lg border border-slate-200 p-4">
            <h2 class="font-semibold text-slate-900">Lodger</h2>
            <p class="mt-2">{{ invoice.tenant?.fullName || 'Unknown lodger' }}</p>
            <p class="text-sm text-slate-600">{{ invoice.tenant?.email }}</p>
            <p class="text-sm text-slate-600">
              {{ invoice.tenant?.phoneNumber }}
            </p>
          </section>

          <section class="rounded-lg border border-slate-200 p-4">
            <h2 class="font-semibold text-slate-900">Property and period</h2>
            <p class="mt-2">{{ invoice.property?.name }}</p>
            <p class="text-sm text-slate-600">{{ invoice.property?.address }}</p>
            <p class="mt-2 text-sm text-slate-600">
              Period:
              {{
                invoice.billingPeriodStart
                  ? formatDate(invoice.billingPeriodStart)
                  : '—'
              }}
              –
              {{
                invoice.billingPeriodEnd
                  ? formatDate(invoice.billingPeriodEnd)
                  : '—'
              }}
            </p>
            <p class="text-sm text-slate-600">
              Due: {{ formatDate(invoice.dueDate) }}
            </p>
          </section>
        </div>

        <section>
          <h2 class="mb-3 font-semibold text-slate-900">Charges</h2>
          <dl class="space-y-2">
            <div class="flex justify-between gap-4">
              <dt>Rent</dt>
              <dd>₱{{ formatMoney(invoice.rentAmount) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Electricity</dt>
              <dd>₱{{ formatMoney(invoice.electricityAmount) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Water</dt>
              <dd>₱{{ formatMoney(invoice.waterAmount) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>Other fees</dt>
              <dd>₱{{ formatMoney(invoice.otherFees) }}</dd>
            </div>
            <div class="flex justify-between gap-4 border-t pt-2 font-semibold">
              <dt>Total</dt>
              <dd>₱{{ formatMoney(invoice.totalAmount) }}</dd>
            </div>
            <div class="flex justify-between gap-4 text-emerald-700">
              <dt>Amount paid</dt>
              <dd>₱{{ formatMoney(invoice.paidAmount) }}</dd>
            </div>
            <div class="flex justify-between gap-4 font-bold text-slate-900">
              <dt>Outstanding balance</dt>
              <dd>₱{{ formatMoney(outstandingBalance) }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="invoice.utilitySplitNotes">
          <h2 class="font-semibold text-slate-900">Notes</h2>
          <p class="mt-2 whitespace-pre-wrap text-slate-700">
            {{ invoice.utilitySplitNotes }}
          </p>
        </section>

        <section>
          <h2 class="mb-3 font-semibold text-slate-900">Payment history</h2>
          <ul v-if="invoice.payments?.length" class="space-y-3">
            <li
              v-for="payment in invoice.payments"
              :key="payment.id"
              class="rounded-lg border border-slate-200 p-4"
            >
              <p class="font-semibold">
                ₱{{ formatMoney(payment.amount) }} ·
                {{ formatDate(payment.paymentDate) }}
              </p>
              <p class="text-sm text-slate-600">
                {{ payment.paymentMethod.replace('_', ' ') }} ·
                {{ payment.isSynced ? 'Confirmed' : 'Awaiting sync' }}
              </p>
              <a
                v-if="payment.receiptUrl"
                :href="payment.receiptUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-1 inline-block text-sm text-msu-maroon underline"
              >
                View receipt
              </a>
            </li>
          </ul>
          <p v-else class="text-sm text-slate-500">No payments recorded.</p>
        </section>
      </section>
    </main>
  </AppLayout>
</template>