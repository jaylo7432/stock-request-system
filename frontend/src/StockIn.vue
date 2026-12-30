<template>
  <div class="page">
    <h2>New Stock-In</h2>

    <form @submit.prevent="submitStockIn" class="new-request-form">
      <h3>Receive Stock</h3>

      <div v-if="itemDropdownOpen" class="dropdown-backdrop" @click="itemDropdownOpen = false"></div>

      <label class="note-label">
        Item
        <div class="item-picker">
          <div class="item-select" @click="itemDropdownOpen = !itemDropdownOpen">
            <span v-if="selectedItemId">{{ selectedItemName(selectedItemId) }}</span>
            <span v-else class="placeholder">Select item</span>
            <span class="arrow">▾</span>
          </div>
          <div class="item-dropdown" v-if="itemDropdownOpen">
            <div
              v-for="it in activeItems"
              :key="it.id"
              class="item-option"
              @click="selectItem(it)"
            >
              <span class="item-name">{{ it.name }} <span class="item-unit">({{ it.unitName }})</span></span>
              <span class="item-stock" :class="stockClass(it.qtyOnHand)">{{ it.qtyOnHand }} in stock</span>
            </div>
          </div>
        </div>
      </label>

      <label class="note-label">
        Quantity Received
        <input type="number" min="1" v-model.number="qty" />
      </label>

      <label class="note-label">
        Unit Cost
        <input type="text" inputmode="numeric" :value="unitCostDisplay" @input="onUnitCostInput" />
      </label>

      <hr />

      <div class="form-grid-3">
        <label class="note-label">
          Importer
          <select v-model.number="importerId">
            <option value="">-- Select importer --</option>
            <option v-for="imp in importers" :key="imp.id" :value="imp.id">{{ imp.name }}</option>
          </select>
        </label>

        <label class="note-label">
          Quarter
          <select v-model.number="quarter">
            <option value="">-- Select quarter --</option>
            <option :value="1">Q1</option>
            <option :value="2">Q2</option>
            <option :value="3">Q3</option>
            <option :value="4">Q4</option>
          </select>
        </label>

        <label class="note-label">
          Year
          <input type="number" v-model.number="year" />
        </label>
      </div>

      <div class="form-grid-3">
        <label class="note-label">
          Import Date
          <input type="date" v-model="importDate" />
        </label>

        <label class="note-label">
          Attach Document
          <input type="file" ref="documentFile" @change="onDocumentFileChange" />
        </label>

        <label class="note-label">
          Select Sheet
          <select disabled>
            <option>-- Upload file first --</option>
          </select>
        </label>
      </div>

      <button type="submit" class="btn-submit" :disabled="submitting">
        {{ submitting ? 'Submitting...' : 'Submit Stock-In' }}
      </button>
      <p v-if="formError" class="error-msg">{{ formError }}</p>
      <p v-if="successMsg" class="success-msg">{{ successMsg }}</p>
    </form>

    <h3>Stock-In History</h3>
    <table class="requests-table">
      <thead>
        <tr>
          <th>Date</th><th>Item</th><th>Qty</th><th>Unit Cost</th>
          <th>Importer</th><th>Quarter/Year</th><th>Status</th><th>Submitted By</th><th>Document</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="h in allStockIns" :key="h.id">
          <td>{{ formatDate(h.receivedDate) }}</td>
          <td>{{ h.itemName }}</td>
          <td>{{ h.qty }}</td>
          <td>{{ h.unitCost }}</td>
          <td>{{ h.importerName || '-' }}</td>
          <td>{{ h.quarter ? ('Q' + h.quarter + ' ' + h.year) : '-' }}</td>
          <td>{{ statusLabel(h.status) }}</td>
          <td>{{ h.receivedByName || '-' }}</td>
          <td>
            <a v-if="h.documentName" :href="documentUrl(h.id)" target="_blank" rel="noopener" class="doc-link">📄 {{ h.documentName }}</a>
            <span v-else class="cell-muted">-</span>
          </td>
        </tr>
        <tr v-if="allStockIns.length === 0">
          <td colspan="9">No stock-in history yet.</td>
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
      importers: [],
      allStockIns: [],
      selectedItemId: '',
      itemDropdownOpen: false,
      qty: 1,
      unitCost: 0,
      unitCostDisplay: '0',
      importerId: '',
      quarter: '',
      year: new Date().getFullYear(),
      importDate: '',
      documentFile: null,
      submitting: false,
      formError: '',
      successMsg: '',
    };
  },
  computed: {
    activeItems() {
      return this.items.filter((it) => it.active);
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
    async loadImporters() {
      const res = await this.authFetch('/api/importers');
      const data = await res.json();
      this.importers = (data.rows || []).filter((i) => i.active);
    },
    async loadAllStockIns() {
      const res = await this.authFetch('/api/stock-in/all');
      const data = await res.json();
      this.allStockIns = data.rows || [];
    },
    selectItem(it) {
      this.selectedItemId = it.id;
      this.itemDropdownOpen = false;
    },
    selectedItemName(itemId) {
      const it = this.items.find((i) => i.id === itemId);
      return it ? `${it.name} (${it.unitName}) — current: ${it.qtyOnHand}` : '';
    },
    stockClass(qty) {
      if (qty <= 0) return 'stock-out';
      if (qty <= 5) return 'stock-low';
      return 'stock-ok';
    },
    documentUrl(batchId) {
      return `/api/stock-in/${batchId}/document?token=${encodeURIComponent(this.token)}`;
    },
    onDocumentFileChange(e) {
      this.documentFile = e.target.files[0] || null;
    },
    async uploadDocument(batchId) {
      if (!this.documentFile) return;
      const formData = new FormData();
      formData.append('document', this.documentFile);
      try {
        const res = await this.authFetch(`/api/stock-in/${batchId}/document`, {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = 'Stock-in submitted, but the document failed to upload: ' + (data.error || 'unknown error');
        }
      } catch (e) {
        this.formError = 'Stock-in submitted, but the document could not be uploaded.';
      }
    },
    onUnitCostInput(e) {
      const digits = e.target.value.replace(/\D/g, '');
      const n = digits === '' ? 0 : Number(digits);
      this.unitCost = n;
      this.unitCostDisplay = n === 0 ? '' : n.toLocaleString('de-DE');
      this.$nextTick(() => {
        e.target.value = this.unitCostDisplay;
      });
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
          body: JSON.stringify({
            qty: this.qty, unit_cost: this.unitCost,
            importer_id: this.importerId || null, quarter: this.quarter || null,
            year: this.year || null, import_date: this.importDate || null,
          }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = data.error || 'Failed to submit stock-in';
          return;
        }
        this.successMsg = `Stock-in submitted (batch #${data.id}). Waiting for warehouse head approval — quantity will update once approved.`;
        if (this.documentFile) {
          await this.uploadDocument(data.id);
        }
        this.selectedItemId = '';
        this.qty = 1;
        this.unitCost = 0;
        this.unitCostDisplay = '';
        this.importerId = '';
        this.quarter = '';
        this.importDate = '';
        this.documentFile = null;
        if (this.$refs.documentFile) this.$refs.documentFile.value = '';
        await this.loadItems();
        await this.loadAllStockIns();
      } catch (e) {
        this.formError = 'Could not reach the server';
      } finally {
        this.submitting = false;
      }
    },
  },
  mounted() {
    this.loadItems();
    this.loadImporters();
    this.loadAllStockIns();
  },
};
</script>