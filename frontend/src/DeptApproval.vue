<template>
  <div class="page">
    <h2>Department Approval</h2>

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
          <td colspan="5">No requests waiting for approval.</td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedDetail" class="modal-overlay" @click.self="selectedDetail = null">
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Request #{{ selectedDetail.id }} — {{ selectedDetail.requesterName }}</h3>
        </div>
        <table>
          <thead><tr><th>Item</th><th>Requested</th></tr></thead>
          <tbody>
            <tr v-for="it in selectedDetail.items" :key="it.requestItemId">
              <td>{{ it.itemName }}</td>
              <td>{{ it.qtyRequested }}</td>
            </tr>
          </tbody>
        </table>

        <label class="note-label">
          Reject reason (required if rejecting)
          <input type="text" v-model="rejectReason" />
        </label>

        <div class="action-buttons">
          <button class="btn-submit" :disabled="acting" @click="approve">
            {{ acting ? 'Working...' : 'Approve' }}
          </button>
          <button class="btn-danger" :disabled="acting" @click="reject">Reject</button>
          <button class="btn-secondary" @click="selectedDetail = null">Close</button>
        </div>
        <p v-if="actionError" class="error-msg">{{ actionError }}</p>
      </div>
    </div>
  </div>
</template>

<script>
export default {
    name: 'DeptApproval',
    props :{
        token: {type: String, required:true},
        user: {type: Object, required:true},
    },
    data() {
        return{
            allRequests: [],
            selectedDetail: null,
            rejectReason: '',
            acting : false,
            actionError: '',
        };
    },
    computed:{
        pendingRequests() {
            return this.allRequests.filter(
                (r) => r.status === 'pending_dept_approval' && r.departmentId === this.user.department_id
            );
        },
    },
    methods: {
        async authFetch(url, options = {}) {
            return fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization :`Bearer ${this.token}`,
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
            return new Date(iso).toLocaleDateString();
        },
        async viewDetail(id) {
            const res = await this.authFetch(`/api/requests/${id}`);
            this.selectedDetail = await res.json();
            this.rejectReason = '';
            this.actionError = '';
        },
        async approve() {
            this.actionError = '';
            this.acting = true;
            try{
                const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/approve`, {
                    method: 'POST',
            });
            const data = await res.json();
            if(!data.ok) {
                this.actionError = data.error || 'Failed to approve';
                return;
            }
            this.selectedDetail = null;
            await this.loadRequests();
        }catch (e) {
            this.actionError = 'Cloud not reach the server';
        }finally {
            this.acting = false;
        }
    },
        async reject() {
      if (!this.rejectReason.trim()) {
        this.actionError = 'Please enter a reject reason.';
        return;
      }
      this.actionError = '';
      this.acting = true;
      try {
        const res = await this.authFetch(`/api/requests/${this.selectedDetail.id}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: this.rejectReason }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.actionError = data.error || 'Failed to reject';
          return;
        }
        this.selectedDetail = null;
        this.rejectReason = '';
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


