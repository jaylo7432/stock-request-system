<template>
  <div class="page">
    <h2>Warehouse Fulfillment</h2>
    <table class="requests-table">
      <thead>
        <tr><th>ID</th><th>Requester</th><th>Branch</th><th>Created</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="r in pendingRequests" :key="r.id">
          <td>{{ r.id }}</td>
          <td>{{ r.requesterName }}</td>
          <td>{{ r.branchName }}</td>
          <td>{{ formatDate(r.createdAt) }}</td>
                    <td><button class="btn-submit" @click="viewDetail(r.id)">Fulfill</button></td>
        </tr>
        <tr v-if="pendingRequests.length === 0">
          <td colspan="5">No requests waiting for fulfillment.</td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedDetail" class="modal-overlay" @click.self="selectedDetail = null">
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Request #{{ selectedDetail.id }} — {{ selectedDetail.requesterName }}</h3>
        </div>
        <table>
            <thead><tr><th>Item</th><th>Requested</th><th>Fulfill Qty</th><th>Reason (if partial)</th><th>Status</th></tr></thead>
            <tbody>
              <tr v-for="line in fulfillLines" :key="line.requestItemId">
                <td>
                  <div class="item-cell-name">{{ line.itemName }}</div>
                  <div class="item-cell-stock" :class="{ 'stock-warning': line.qtyOnHand < line.qtyRequested }">
                    {{ line.qtyOnHand }} in stock<span v-if="line.qtyOnHand < line.qtyRequested"> — not enough</span>
                  </div>
                </td>
                <td>{{ line.qtyRequested }}</td>
                <td><input type="number" min="0" :max="line.qtyRequested" v-model.number="line.qtyFulfilled" /></td>
              <td><input type="text" v-model="line.reason" placeholder="e.g. out of stock" /></td>
              <td><span class="badge" :class="lineBadgeClass(line)">{{ lineBadgeText(line) }}</span></td>
            </tr>
          </tbody>
        </table>

        <div class="action-buttons">
          <button class="btn-submit" :disabled="acting" @click="submitFulfillment">
            {{ acting ? 'Submitting...' : 'Confirm Fulfillment' }}
          </button>
          <button class="btn-secondary" @click="selectedDetail = null">Close</button>
        </div>
        <p v-if="actionError" class="error-msg">{{ actionError }}</p>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'WarehouseFulfillment',
  props: {
    token: { type: String, required: true },
    user: { type: Object, required: true },
  },
  data() {
    return {
      items: [],
      allRequests: [],
      selectedDetail: null,
      fulfillLines: [],
      acting: false,
      actionError: '',
    };
  },
  computed: {
    pendingRequests() {
      return this.allRequests.filter((r) => r.status === 'pending_fulfillment');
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
    async loadRequests() {
      const res = await this.authFetch('/api/requests');
      const data = await res.json();
      this.allRequests = data.rows || [];
    },

    async loadItems() {
      const res = await this.authFetch('/api/items');
      const data = await res.json();
      this.items = data.rows || [];
    },

    formatDate(iso) {
      if (!iso) return '';
      return new Date(iso).toLocaleString();
    },
    lineBadgeClass(line) {
      if (line.qtyFulfilled >= line.qtyRequested && line.qtyFulfilled > 0) return 'badge-good';
      if (line.qtyFulfilled > 0) return 'badge-pending';
      return 'badge-bad';
    },
    lineBadgeText(line) {
      if (line.qtyFulfilled >= line.qtyRequested && line.qtyFulfilled > 0) return 'Full';
      if (line.qtyFulfilled > 0) return 'Partial';
      return 'None';
    },
    async viewDetail(id) {
      const res = await this.authFetch(`/api/requests/${id}`);
      this.selectedDetail = await res.json();
      this.fulfillLines = this.selectedDetail.items.map((it) => {
        const stockItem = this.items.find((i) => i.id === it.itemId);
        return {
          requestItemId: it.requestItemId,
          itemName: it.itemName,
          qtyRequested: it.qtyRequested,
          qtyFulfilled: it.qtyRequested,
          qtyOnHand: stockItem ? stockItem.qtyOnHand : 0,
          reason: '',
        };
      });
      
      this.actionError = '';
    },
    async submitFulfillment() {
      this.actionError = '';
      this.acting = true;
      try {
        const fulfillments = this.fulfillLines.map((line) => ({
          requestItemId: line.requestItemId,
          qtyFulfilled: line.qtyFulfilled,
          reason: line.reason || null,
        }));
        const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/fulfill`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fulfillments }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.actionError = data.error || 'Failed to fulfill';
          return;
        }
        this.selectedDetail = null;
        await this.loadRequests();
      } catch (e) {
        this.actionError = 'Could not reach the server';
      } finally {
        this.acting = false;
      }
    },
  },
  mounted() {
    this.loadItems();
    this.loadRequests();
  },
};
</script>









