<template>
  <div class="page">
    <h2>Warehouse Head Confirmation</h2>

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
          <td><button class="btn-view" @click="viewDetail(r.id)">View</button></td>
        </tr>
        <tr v-if="pendingRequests.length === 0">
          <td colspan="5">No requests waiting for final confirmation.</td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedDetail" class="modal-overlay" @click.self="selectedDetail = null">
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Request #{{ selectedDetail.id }} — {{ selectedDetail.requesterName }}</h3>
        </div>
        <table>
          <thead><tr><th>Item</th><th>Requested</th><th>Fulfilled</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="it in selectedDetail.items" :key="it.requestItemId">
              <td>{{ it.itemName }}</td>
              <td>{{ it.qtyRequested }}</td>
              <td>{{ it.qtyFulfilled }}</td>
              <td><span class="badge" :class="lineBadgeClass(it)">{{ lineBadgeText(it) }}</span></td>
            </tr>
          </tbody>
        </table>

        <div class="action-buttons">
          <button class="btn-submit" :disabled="acting" @click="confirm">
            {{ acting ? 'Confirming...' : 'Confirm' }}
          </button>
          <button class="btn-reject" :disabled="acting" @click="reject">
            {{ acting ? 'Rejecting...' : 'Reject' }}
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
    name: 'WarehouseConfirm',
    props: {
        token: {type:String, required: true},
        user: {type: Object, required: true},
    },
    data(){
        return{
            allRequests: [],
            selectedDetail: null,
            acting:false,
            actionError:'',
        };
    },
    computed: {
        pendingRequests(){
            return this.allRequests.filter((r) => r.status === 'pending_warehouse_approval');
        },
    },
    methods: {
        async authFetch(url, options = {}) {
            return fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization:`Bearer ${this.token}`,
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
    lineBadgeClass(it) {
      if (it.qtyFulfilled >= it.qtyRequested && it.qtyFulfilled > 0) return 'badge-good';
      if (it.qtyFulfilled > 0) return 'badge-pending';
      return 'badge-bad';
    },
    lineBadgeText(it) {
      if (it.qtyFulfilled >= it.qtyRequested && it.qtyFulfilled > 0) return 'Full';
      if (it.qtyFulfilled > 0) return 'Partial';
      return 'None';
    },
        async viewDetail(id) {
      const res = await this.authFetch(`/api/requests/${id}`);
      this.selectedDetail = await res.json();
      this.actionError = '';
    },
    async confirm() {
      this.actionError = '';
      this.acting = true;
      try {
        const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/confirm`, {
          method: 'POST',
        });
        const data = await res.json();
        if (!data.ok) {
          this.actionError = data.error || 'Failed to confirm';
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
    async reject() {
      this.actionError='';
      this.acting = true;
      try{
        const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/reject-warehouse`,{
          method : 'POST',
        });
        const data = await res.json();
        if(!data.ok) {
          this.actionError = data.error || 'Failed to reject';
          return;
        }
        this.selectedDetail = null;
        await this.loadRequests();
      }catch (e) {
        this.actionError ='Could not reach the server';
      }finally {
        this.acting = false;
      }
    }
  },


  mounted() {
    this.loadRequests();
  },
};
</script>