<template>
  <div class="page">
    <h2>New Stock-In</h2>

    <form @submit.prevent="submitStockIn" class="new-request-form">
      <h3>Receive Stock</h3>

      <label class="note-label">
        Item
        <select v-model.number="selectedItemId" @change="onItemChange" required>
          <option value="" disabled>Select item</option>
          <option v-for="it in items" :key="it.id" :value="it.id">
            {{ it.name }} ({{ it.unitName }}) — current: {{ it.qtyOnHand }}
          </option>
        </select>
      </label>

      <label class="note-label">
        Quantity Received
        <input type="number" min="1" v-model.number="qty" />
      </label>

      <label class="note-label">
        Unit Cost
        <input type="number" min="0" step="0.01" v-model.number="unitCost" />
      </label>

      <label class="note-label">
        Note (optional)
        <input type="text" v-model="note" />
      </label>

      <button type="submit" class="btn-submit" :disabled="submitting">
        {{ submitting ? 'Submitting...' : 'Submit Stock-In' }}
      </button>
      <p v-if="formError" class="error-msg">{{ formError }}</p>
      <p v-if="successMsg" class="success-msg">{{ successMsg }}</p>
    </form>

    <h3 v-if="selectedItemId">Stock-In History — {{ selectedItemName }}</h3>
    <table class="requests-table" v-if="selectedItemId">
      <thead>
        <tr><th>Date</th><th>Qty</th><th>Unit Cost</th><th>Status</th><th>Received By</th><th>Note</th></tr>
      </thead>
      <tbody>
        <tr v-for="h in history" :key="h.id">
          <td>{{ formatDate(h.receivedDate) }}</td>
          <td>{{ h.qty }}</td>
          <td>{{ h.unitCost }}</td>
          <td>{{ statusLabel(h.status) }}</td>
          <td>{{ h.receivedByName || '-' }}</td>
          <td>{{ h.status === 'rejected' ? (h.rejectReason || '-') : (h.note || '-') }}</td>
        </tr>
        <tr v-if="history.length === 0">
          <td colspan="6">No stock-in history yet for this item.</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
export default {
  name: 'StockIn',
  props: {
    token: { type: String, required: true },
  },
  data() {
    return {
      items: [],
      selectedItemId: '',
      qty: 1,
      unitCost: 0,
      note: '',
      submitting: false,
      formError: '',
      successMsg: '',
      history: [],
    };
  },
  computed: {
    selectedItemName() {
      const it = this.items.find((i) => i.id === this.selectedItemId);
      return it ? it.name : '';
    },
  },
  methods: {
    async authFetch(url, options = {}) {
      return fetch(url, {
        ...options,
        headers: {
          ...(options.headers || {}),
          Authorization: `Bearer ${this.token}`,
        },
      });
    },
    async loadItems() {
      const res = await this.authFetch('/api/items');
      const data = await res.json();
      this.items = data.rows || [];
    },
    async onItemChange() {
      this.history = [];
      if (!this.selectedItemId) return;
      const res = await this.authFetch(`/api/items/${this.selectedItemId}/stock-in`);
      const data = await res.json();
      this.history = data.rows || [];
    },
    formatDate(iso) {
      if (!iso) return '';
      return new Date(iso).toLocaleString();
    },
    statusLabel(status) {
      const map = { pending_approval: 'Pending approval', approved: 'Approved', rejected: 'Rejected' };
      return map[status] || status;
    },
    async submitStockIn() {
      this.formError = '';
      this.successMsg = '';
      if (!this.selectedItemId) {
        this.formError = 'Please select an item.';
        return;
      }
      if (!this.qty || this.qty <= 0) {
        this.formError = 'Quantity must be greater than 0.';
        return;
      }
      if (this.unitCost == null || this.unitCost < 0) {
        this.formError = 'Unit cost must be 0 or more.';
        return;
      }
      this.submitting = true;
      try {
        const res = await this.authFetch(`/api/items/${this.selectedItemId}/stock-in`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qty: this.qty, unit_cost: this.unitCost, note: this.note }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = data.error || 'Failed to submit stock-in';
          return;
        }
        this.successMsg = `Stock-in submitted (batch #${data.id}). Waiting for warehouse head approval — quantity will update once approved.`;
        this.qty = 1;
        this.unitCost = 0;
        this.note = '';
        await this.loadItems();
        await this.onItemChange();
      } catch (e) {
        this.formError = 'Could not reach the server';
      } finally {
        this.submitting = false;
      }
    },
  },
  mounted() {
    this.loadItems();
  },
};
</script>

