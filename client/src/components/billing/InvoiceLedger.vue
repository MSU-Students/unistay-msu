<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { CheckCircle2, Clock, Download, Printer, TriangleAlert } from 'lucide-vue-next';
import { useBillingStore } from '../../stores/billing';
import { Invoice, Payment } from '../../types';

const billingStore = useBillingStore();
const printingInvoiceId = ref<string | null>(null);
const anomaliesOnly = ref(false);

const anomalyCount = computed(() =>
  billingStore.invoices.reduce(
    (count, invoice) =>
      count + (invoice.payments || []).filter((payment) => payment.is_anomaly).length,
    0,
  ) + billingStore.unassignedPayments.length,
);

const displayedInvoices = computed(() =>
  anomaliesOnly.value
    ? billingStore.invoices.filter((invoice) =>
        invoice.payments?.some((payment) => payment.is_anomaly),
      )
    : billingStore.invoices,
);

function visiblePayments(invoice: Invoice): Payment[] {
  const payments = invoice.payments || [];
  return anomaliesOnly.value ? payments.filter((payment) => payment.is_anomaly) : payments;
}

function invoiceHasAnomaly(invoice: Invoice): boolean {
  return Boolean(invoice.payments?.some((payment) => payment.is_anomaly));
}

function anomalyTooltip(payment: Payment): string {
  const details = payment.anomaly_details;
  return details ? `${details.type}: ${details.reason}` : 'Payment flagged for review.';
}
const printingLedger = ref(false);
const searchQuery = ref('');
const statusFilter = ref('');
const propertyFilter = ref('');
const periodFilter = ref('');
const sortBy = ref<'dueDate' | 'balance' | 'tenant'>('dueDate');
const sortDirection = ref<'asc' | 'desc'>('asc');
const currentPage = ref(1);
const pageSize = ref(10);

const properties = computed(() => {
  const uniqueProperties = new Map<string, string>();
  billingStore.invoices.forEach((invoice) => {
    if (invoice.property?.id && invoice.property.name) {
      uniqueProperties.set(invoice.property.id, invoice.property.name);
    }
  });
  return [...uniqueProperties].map(([id, name]) => ({ id, name }));
});

const billingPeriods = computed(() => [...new Set(
  billingStore.invoices
    .map((invoice) => invoice.createdAt?.slice(0, 7))
    .filter((period): period is string => Boolean(period) && /^\d{4}-\d{2}$/.test(period)),
)].sort().reverse());

function getInvoiceStatus(invoice: Invoice): Invoice['status'] {
  if (getOutstandingBalance(invoice) <= 0) return 'paid';
  const dueDate = invoice.dueDate?.slice(0, 10);
  const localToday = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  if (dueDate && dueDate < localToday) return 'overdue';
  return Number(invoice.paidAmount) > 0 ? 'partially_paid' : 'unpaid';
}

const filteredInvoices = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase();
  return billingStore.invoices.filter((invoice) => {
    const matchesSearch = !query || [
      invoice.tenant?.fullName,
      invoice.unit?.roomNumber,
      invoice.invoiceNumber,
    ].some((value) => value?.toLocaleLowerCase().includes(query));
    const matchesStatus = !statusFilter.value || getInvoiceStatus(invoice) === statusFilter.value;
    const matchesProperty = !propertyFilter.value || invoice.property?.id === propertyFilter.value;
    const matchesPeriod = !periodFilter.value || invoice.createdAt?.slice(0, 7) === periodFilter.value;
    return matchesSearch && matchesStatus && matchesProperty && matchesPeriod;
  });
});

const sortedInvoices = computed(() => [...filteredInvoices.value].sort((a, b) => {
  let comparison = 0;
  if (sortBy.value === 'balance') {
    comparison = getOutstandingBalance(a) - getOutstandingBalance(b);
  } else if (sortBy.value === 'tenant') {
    comparison = (a.tenant?.fullName || '').localeCompare(b.tenant?.fullName || '');
  } else {
    comparison = (a.dueDate || '').localeCompare(b.dueDate || '');
  }
  return sortDirection.value === 'asc' ? comparison : -comparison;
}));

const pageCount = computed(() => Math.max(1, Math.ceil(sortedInvoices.value.length / pageSize.value)));
const pageInvoices = computed(() => {
  if (printingLedger.value || printingInvoiceId.value) return sortedInvoices.value;
  const start = (currentPage.value - 1) * pageSize.value;
  return sortedInvoices.value.slice(start, start + pageSize.value);
});

watch([searchQuery, statusFilter, propertyFilter, periodFilter, pageSize], () => {
  currentPage.value = 1;
});
watch(pageCount, (count) => {
  if (currentPage.value > count) currentPage.value = count;
});

const csvHeaders = [
  'Invoice number',
  'Property',
  'Unit',
  'Rent',
  'Electricity',
  'Water',
  'Other fees',
  'Total charges',
  'Total paid',
  'Outstanding balance',
  'Invoice status',
  'Due date',
  'Payment date',
  'Payment amount',
  'Payment method',
  'Payment status',
  'Receipt',
];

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
    : date.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function getOutstandingBalance(invoice: Invoice) {
  return Math.max(0, Number(invoice.totalAmount) - Number(invoice.paidAmount));
}

function getStatusClass(status: Invoice['status']) {
  if (status === 'paid') return 'bg-emerald-100 text-emerald-800';
  if (status === 'partially_paid') return 'bg-amber-100 text-amber-800';
  if (status === 'overdue') return 'bg-red-100 text-red-800';
  return 'bg-slate-100 text-slate-700';
}

function escapeCsvCell(value: unknown) {
  const text = String(value ?? '');
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function invoiceToCsvRows(invoice: Invoice) {
  const payments: Array<Payment | undefined> = invoice.payments?.length
    ? invoice.payments
    : [undefined];

  return payments.map((payment) => [
    invoice.invoiceNumber,
    invoice.property?.name,
    invoice.unit?.roomNumber,
    invoice.rentAmount,
    invoice.electricityAmount,
    invoice.waterAmount,
    invoice.otherFees,
    invoice.totalAmount,
    invoice.paidAmount,
    getOutstandingBalance(invoice),
    getInvoiceStatus(invoice).replace('_', ' '),
    formatDate(invoice.dueDate),
    payment ? formatDate(payment.paymentDate) : '',
    payment?.amount,
    payment?.paymentMethod?.replace('_', ' '),
    payment ? (payment.isSynced ? 'Confirmed' : 'Awaiting sync') : '',
    payment?.receiptUrl,
  ]);
}

function downloadCsv(invoices: Invoice[], filename: string) {
  const rows = invoices.flatMap(invoiceToCsvRows);
  const csv = [csvHeaders, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function downloadLedger() {
  downloadCsv(sortedInvoices.value, 'unistay-rent-payment-ledger.csv');
}

function downloadInvoice(invoice: Invoice) {
  const safeInvoiceNumber = invoice.invoiceNumber.replace(/[^a-zA-Z0-9-_]/g, '-');
  downloadCsv([invoice], `unistay-invoice-${safeInvoiceNumber}.csv`);
}

async function printLedger() {
  printingLedger.value = true;
  await nextTick();
  window.addEventListener('afterprint', () => {
    printingLedger.value = false;
  }, { once: true });
  window.print();
}

async function printInvoice(invoiceId: string) {
  printingInvoiceId.value = invoiceId;
  await nextTick();
  window.addEventListener(
    'afterprint',
    () => { printingInvoiceId.value = null; },
    { once: true },
  );
  window.print();
}
</script>

<template>
  <section id="rent-ledger" class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
      <div>
        <h2 class="text-sm font-bold text-slate-800">Monthly Invoices & Payment Ledger</h2>
        <p class="mt-1 text-xs text-slate-500">Paid and outstanding balances with recorded payment details.</p>
      </div>
      <div class="print-hidden flex gap-2">
        <button
          type="button"
          :aria-pressed="anomaliesOnly"
          @click="anomaliesOnly = !anomaliesOnly"
          class="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold transition-colors"
          :class="anomaliesOnly
            ? 'border-amber-400 bg-amber-100 text-amber-900'
            : 'border-amber-300 text-amber-800 hover:bg-amber-50'"
        >
          <TriangleAlert class="h-3.5 w-3.5" />
          Anomalies only ({{ anomalyCount }})
        </button>
        <button
          @click="downloadLedger"
          :disabled="billingStore.invoices.length === 0"
          class="inline-flex items-center gap-1.5 rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download class="h-3.5 w-3.5" />Download CSV
        </button>
        <button
          @click="printLedger"
          :disabled="billingStore.invoices.length === 0"
          class="inline-flex items-center gap-1.5 rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Printer class="h-3.5 w-3.5" />Print
        </button>
      </div>
    </div>

    <div
      v-if="billingStore.loadError"
      role="alert"
      class="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-800"
    >
      {{ billingStore.loadError }}
    </div>

    <div
      v-if="billingStore.unassignedPaymentsError"
      role="alert"
      class="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-800"
    >
      {{ billingStore.unassignedPaymentsError }}
    </div>

    <section
      v-if="billingStore.unassignedPayments.length"
      aria-label="Unassigned payments requiring review"
      class="border-b border-amber-200 bg-amber-50/70 px-5 py-4"
    >
      <h3 class="text-xs font-bold text-amber-950">
        Unassigned payments · {{ billingStore.unassignedPayments.length }}
      </h3>
      <ul class="mt-2 space-y-2">
        <li
          v-for="payment in billingStore.unassignedPayments"
          :key="payment.id"
          class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2"
        >
          <div>
            <div class="font-semibold text-slate-800">
              ₱{{ formatMoney(payment.amount) }} · {{ formatDate(payment.paymentDate) }}
            </div>
            <div class="text-[11px] text-slate-500">
              {{ payment.offlineReferenceId || payment.id }} · No linked invoice
            </div>
          </div>
          <span
            :title="anomalyTooltip(payment)"
            :aria-label="`Payment anomaly: ${anomalyTooltip(payment)}`"
            class="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
          >
            <TriangleAlert class="h-3 w-3" />
            {{ payment.anomaly_details?.severity || 'HIGH' }} anomaly
          </span>
        </li>
      </ul>
    </section>

    <div class="print-hidden grid grid-cols-1 gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Search tenant, room, or invoice</span>
        <input v-model="searchQuery" type="search" placeholder="Name, room, or invoice number"
          class="w-full rounded border border-slate-300 px-3 py-2" />
      </label>
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Invoice status</span>
        <select v-model="statusFilter" class="w-full rounded border border-slate-300 bg-white px-3 py-2">
          <option value="">All statuses</option>
          <option value="paid">Paid</option>
          <option value="partially_paid">Partially paid</option>
          <option value="overdue">Overdue</option>
          <option value="unpaid">Unpaid</option>
        </select>
      </label>
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Housing facility</span>
        <select v-model="propertyFilter" class="w-full rounded border border-slate-300 bg-white px-3 py-2">
          <option value="">All facilities</option>
          <option v-for="property in properties" :key="property.id" :value="property.id">
            {{ property.name }}
          </option>
        </select>
      </label>
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Billing period</span>
        <input v-model="periodFilter" type="month" :max="billingPeriods[0] || undefined"
          class="w-full rounded border border-slate-300 px-3 py-2" />
      </label>
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Sort by</span>
        <select v-model="sortBy" class="w-full rounded border border-slate-300 bg-white px-3 py-2">
          <option value="dueDate">Due date</option>
          <option value="balance">Outstanding balance</option>
          <option value="tenant">Occupant name</option>
        </select>
      </label>
      <label class="text-xs font-medium text-slate-600">
        <span class="mb-1 block">Rows per page</span>
        <select v-model.number="pageSize" class="w-full rounded border border-slate-300 bg-white px-3 py-2">
          <option :value="10">10</option>
          <option :value="25">25</option>
          <option :value="50">50</option>
        </select>
      </label>
      <div class="flex items-end">
        <button type="button" @click="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'"
          class="rounded border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          :aria-label="`Sort ${sortDirection === 'asc' ? 'ascending' : 'descending'}`">
          {{ sortDirection === 'asc' ? 'Ascending' : 'Descending' }}
        </button>
      </div>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[1180px] text-left text-xs">
        <thead class="border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-500">
          <tr>
            <th class="px-4 py-3">Invoice / Unit</th>
            <th class="px-4 py-3">Monthly charges</th>
            <th class="px-4 py-3">Total</th>
            <th class="px-4 py-3">Paid</th>
            <th class="px-4 py-3">Outstanding</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3">Due date</th>
            <th class="px-4 py-3">Payment history</th>
            <th class="print-hidden px-4 py-3">Invoice actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-if="billingStore.loading">
            <td colspan="9" class="px-5 py-8 text-center text-slate-500">Loading billing records…</td>
          </tr>
          <tr v-else-if="displayedInvoices.length === 0">
            <td colspan="9" class="px-5 py-8 text-center text-slate-400">
              {{
                anomaliesOnly && anomalyCount > 0
                  ? 'No invoice-linked anomaly records; review unassigned payments above.'
                  : anomaliesOnly
                    ? 'No payment anomalies found.'
                    : 'No billing records found.'
              }}
            </td>
          </tr>
          <tr v-else-if="filteredInvoices.length === 0">
            <td colspan="9" class="px-5 py-8 text-center text-slate-400">No invoices match these filters.</td>
          </tr>
          <template v-else>
            <tr
              v-for="invoice in pageInvoices"
              :key="invoice.id"
              :class="[
                'align-top hover:bg-slate-50',
                invoiceHasAnomaly(invoice) ? 'border-l-4 border-amber-500 bg-amber-50/70' : '',
                printingInvoiceId && printingInvoiceId !== invoice.id ? 'invoice-row-print-hidden' : '',
              ]"
            >
              <td class="px-4 py-3">
                <div class="font-semibold text-slate-800">{{ invoice.invoiceNumber }}</div>
                <div class="mt-1 text-slate-500">{{ invoice.tenant?.fullName || 'Tenant' }}</div>
                <div class="mt-1 text-slate-500">{{ invoice.property?.name || 'Property' }}</div>
                <div class="text-slate-500">Unit {{ invoice.unit?.roomNumber || '—' }}</div>
              </td>
              <td class="px-4 py-3 text-slate-600">
                <div>Rent: ₱{{ formatMoney(invoice.rentAmount) }}</div>
                <div>Electricity: ₱{{ formatMoney(invoice.electricityAmount) }}</div>
                <div>Water: ₱{{ formatMoney(invoice.waterAmount) }}</div>
                <div>Other: ₱{{ formatMoney(invoice.otherFees) }}</div>
              </td>
              <td class="whitespace-nowrap px-4 py-3 font-bold text-slate-900">
                ₱{{ formatMoney(invoice.totalAmount) }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-emerald-700">
                ₱{{ formatMoney(invoice.paidAmount) }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                ₱{{ formatMoney(getOutstandingBalance(invoice)) }}
              </td>
              <td class="px-4 py-3">
                <span
                  :class="[
                    getStatusClass(getInvoiceStatus(invoice)),
                    'whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                  ]"
                >
                  {{ getInvoiceStatus(invoice).replace('_', ' ') }}
                </span>
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-slate-500">
                {{ formatDate(invoice.dueDate) }}
              </td>
              <td class="px-4 py-3">
                <ul v-if="visiblePayments(invoice).length" class="space-y-2">
                  <li
                    v-for="payment in visiblePayments(invoice)"
                    :key="payment.id"
                    :class="[
                      'min-w-44 border-b border-slate-100 pb-2 last:border-0',
                      payment.is_anomaly ? 'rounded bg-amber-50 p-2' : '',
                    ]"
                  >
                    <div class="flex items-center gap-1.5 font-semibold text-slate-700">
                      <CheckCircle2 v-if="payment.isSynced" class="h-3.5 w-3.5 text-emerald-600" />
                      <Clock v-else class="h-3.5 w-3.5 text-amber-600" />
                      ₱{{ formatMoney(payment.amount) }} · {{ formatDate(payment.paymentDate) }}
                    </div>
                    <div class="mt-0.5 text-slate-500">
                      {{ payment.paymentMethod.replace('_', ' ') }} ·
                      {{ payment.isSynced ? 'Confirmed' : 'Awaiting sync' }}
                    </div>
                    <span
                      v-if="payment.is_anomaly"
                      :title="anomalyTooltip(payment)"
                      :aria-label="`Payment anomaly: ${anomalyTooltip(payment)}`"
                      class="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                    >
                      <TriangleAlert class="h-3 w-3" />
                      {{ payment.anomaly_details?.severity || 'Review' }} anomaly
                    </span>
                    <a
                      v-if="payment.receiptUrl"
                      :href="payment.receiptUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="mt-0.5 inline-block text-msu-maroon underline"
                    >
                      View receipt
                    </a>
                  </li>
                </ul>
                <span v-else class="text-slate-400">No payments recorded</span>
              </td>
              <td class="print-hidden px-4 py-3">
                <div class="flex flex-col items-start gap-2">
                  <button
                    type="button"
                    @click="downloadInvoice(invoice)"
                    class="inline-flex items-center gap-1 text-left font-semibold text-msu-maroon hover:underline"
                  >
                    <Download class="h-3.5 w-3.5" />
                    Download invoice
                  </button>
                  <button
                    type="button"
                    @click="printInvoice(invoice.id)"
                    class="inline-flex items-center gap-1 text-left font-semibold text-slate-700 hover:underline"
                  >
                    <Printer class="h-3.5 w-3.5" />
                    Print invoice
                  </button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <div class="print-hidden flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
      <span>
        {{ sortedInvoices.length ? (currentPage - 1) * pageSize + 1 : 0 }}–{{
          Math.min(currentPage * pageSize, sortedInvoices.length)
        }} of {{ sortedInvoices.length }} invoices
      </span>
      <div class="flex items-center gap-2">
        <button type="button" @click="currentPage = Math.max(1, currentPage - 1)" :disabled="currentPage <= 1"
          class="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40">
          Previous
        </button>
        <span>Page {{ currentPage }} of {{ pageCount }}</span>
        <button type="button" @click="currentPage = Math.min(pageCount, currentPage + 1)"
          :disabled="currentPage >= pageCount"
          class="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40">
          Next
        </button>
      </div>
    </div>
  </section>
</template>

<style>
@media print {
  body * {
    visibility: hidden !important;
  }

  #rent-ledger,
  #rent-ledger * {
    visibility: visible !important;
  }

  #rent-ledger {
    position: absolute;
    inset: 0;
    width: 100%;
    overflow: visible !important;
    border: 0 !important;
    box-shadow: none !important;
  }

  #rent-ledger .print-hidden,
  #rent-ledger .invoice-row-print-hidden {
    display: none !important;
  }

  #rent-ledger table {
    min-width: 0 !important;
    font-size: 9pt;
  }
}
</style>
