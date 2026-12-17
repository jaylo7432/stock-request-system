<template>
  <div class="page">
    <h2>My Requests</h2>

    <form @submit.prevent="submitRequest" class="new-request-form">
      <h3>New Request</h3>

      <div v-for="(line, idx) in lines" :key="idx" class="request-line">
        <select v-model.number="line.itemId">
          <option value="" disabled>Select item</option>
          <option v-for="it in items" :key="it.id" :value="it.id">
            {{ it.name }} ({{ it.unitName }})
          </option>
        </select>
        <input type="number" min="1" v-model.number="line.qty" placeholder="Qty" />
        <button type="button" class="btn-remove" @click="removeLine(idx)" v-if="lines.length > 1">✕</button>
      </div>
      <button type="button" class="btn-add" @click="addLine">+ Add item</button>

      <label class="note-label">
        Note (optional)
        <input type="text" v-model="note" />
      </label>

      <button type="submit" class="btn-submit" :disabled="submitting">
        {{ submitting ? 'Submitting...' : 'Submit Request' }}
      </button>
      <p v-if="formError" class="error-msg">{{ formError }}</p>
    </form>

    <h3>My Request History</h3>
    <table class="requests-table">
      <thead>
        <tr><th>ID</th><th>Status</th><th>Created</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="r in myRequests" :key="r.id">
          <td>{{ r.id }}</td>
          <td><span class="badge" :class="badgeClass(r.status)">{{ statusLabel(r.status) }}</span></td>
          <td>{{ formatDate(r.createdAt) }}</td>
          <td><button class="btn-view" @click="viewDetail(r.id)">View</button></td>
        </tr>
        <tr v-if="myRequests.length === 0">
          <td colspan="4">No requests yet.</td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedDetail" class="modal-overlay" @click.self="selectedDetail = null">
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Request #{{ selectedDetail.id }}</h3>
          <span class="badge" :class="badgeClass(selectedDetail.status)">{{ statusLabel(selectedDetail.status) }}</span>
        </div>

        <p v-if="selectedDetail.deptRejectReason" class="error-msg">
          Rejected reason: {{ selectedDetail.deptRejectReason }}
        </p>

        <table>
          <thead><tr><th>Item</th><th>Requested</th><th>Fulfilled</th></tr></thead>
          <tbody>
            <tr v-for="it in selectedDetail.items" :key="it.requestItemId">
              <td>{{ it.itemName }}</td>
              <td>{{ it.qtyRequested }}</td>
              <td>{{ it.qtyFulfilled }}</td>
            </tr>
          </tbody>
        </table>

        <div class="action-buttons">
          <button class="btn-secondary" @click="selectedDetail = null">Close</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'MyRequests',
  props: {
    token: { type: String, required: true },
    user: { type: Object, required: true },
  },
  data() {
    return {
      items: [],
      allRequests: [],
      lines: [{ itemId: '', qty: 1 }],
      note: '',
      submitting: false,
      formError: '',
      selectedDetail: null,
    };
  },
  computed: {
    myRequests() {
      return this.allRequests.filter((r) => r.requesterId === this.user.id);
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
    async loadRequests() {
      const res = await this.authFetch('/api/requests');
      const data = await res.json();
      this.allRequests = data.rows || [];
    },
    addLine() {
      this.lines.push({ itemId: '', qty: 1 });
    },
    removeLine(idx) {
      this.lines.splice(idx, 1);
    },
    statusLabel(status) {
      const map = {
        pending_dept_approval: 'Waiting for department approval',
        pending_fulfillment: 'Waiting for warehouse to fulfill',
        pending_warehouse_approval: 'Waiting for warehouse head confirmation',
        completed: 'Completed',
        rejected_by_dept: 'Rejected',
      };
      return map[status] || status;
    },
    formatDate(iso) {
      if (!iso) return '';
      return new Date(iso).toLocaleString();
    },
    badgeClass(status) {
      if (status === 'completed') return 'badge-good';
      if (status === 'rejected_by_dept') return 'badge-bad';
      return 'badge-pending';
    },
    async viewDetail(id) {
      const res = await this.authFetch(`/api/requests/${id}`);
      this.selectedDetail = await res.json();
    },
    async submitRequest() {
      this.formError = '';
      const validLines = this.lines.filter((l) => l.itemId && l.qty > 0);
      if (validLines.length === 0) {
        this.formError = 'Add at least one item with a quantity.';
        return;
      }
      this.submitting = true;
      try {
        const res = await this.authFetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            note: this.note,
            items: validLines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
          }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = data.error || 'Failed to submit request';
          return;
        }
        this.lines = [{ itemId: '', qty: 1 }];
        this.note = '';
        await this.loadRequests();
      } catch (e) {
        this.formError = 'Could not reach the server';
      } finally {
        this.submitting = false;
      }
    },
  },
  mounted() {
    this.loadItems();
    this.loadRequests();
  },
};
</script>