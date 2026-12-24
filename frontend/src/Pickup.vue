<template>
     <div class="page">
    <h2>Items Ready for Pickup</h2>

    <table class="requests-table">
      <thead>
        <tr><th>ID</th><th>Requester</th><th>Branch</th><th>Created</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="r in awaitingPickup" :key="r.id">
          <td>{{ r.id }}</td>
          <td>{{ r.requesterName }}</td>
          <td>{{ r.branchName }}</td>
          <td>{{ formatDate(r.createdAt) }}</td>
          <td><button class="btn-view" @click="viewDetail(r.id)">View</button></td>
        </tr>
        <tr v-if="awaitingPickup.length === 0">
          <td colspan="5">No items waiting for pickup.</td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedDetail" class="modal-overlay" @click.self="selectedDetail = null">
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Request #{{ selectedDetail.id }} — {{ selectedDetail.requesterName }}</h3>
        </div>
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
            <button class="btn-submit" :disabled="acting" @click="confirmPickup">
                {{ acting ? 'Confirming...' : 'Confirm Received' }}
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
    name: 'Pickup',
    props: {
        token: { type: String, required: true },
        user: { type: Object, required: true },
    },
    data() {
        return {
            allRequests: [],
            selectedDetail: null,
            acting: false,
            actionError: '',
        };
    },
    computed: {
        awaitingPickup() {
            return this.allRequests.filter((r) => r.status === 'awaiting_pickup');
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
        formatDate(iso) {
            if (!iso) return '';
            return new Date(iso).toLocaleString();
        },
        async viewDetail(id) {
            const res = await this.authFetch(`/api/requests/${id}`);
            this.selectedDetail = await res.json();
            this.actionError = '';
        },
        async confirmPickup() {
            this.actionError = '';
            this.acting = true;
            try {
                const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/pickup`, {
                    method: 'POST',
                });
                const data = await res.json();
                if (!data.ok) {
                    this.actionError = data.error || 'Failed to confirm pickup';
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
        this.loadRequests();
    },
};
</script>