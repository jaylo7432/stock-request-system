<template>
    <div class="page">
        <h2>Stock-In-Pending Approval</h2>

        <p v-if="loadError" class="error-msg">{{ loadError }}</p>
        <p v-if="actionError" class="error-msg">{{ actionError }}</p>


        <table class="requests-table">
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th class="num">Qty</th>
                    <th class="num">Unit Cost</th>
                    <th>Submittted By</th>
                    <th>Note</th>
                    <th>Document</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="row in rows" :key="row.id">
                    <td>{{ formatDate(row.receivedDate) }}</td>
                    <td>{{ row.itemName }}</td>
                    <td class="num">{{ row.qty }}</td>
                    <td class="num">{{ formatMoney(row.unitCost) }}</td>
                    <td>{{ row.receivedByName || '-' }}</td>
                    <td><span :class="{ 'cell-muted': !row.note }">{{ row.note || '-' }}</span></td>
                    <td>
                        <a v-if="row.documentName" :href="documentUrl(row.id)" target="_blank" rel="noopener" class="doc-link">📄 {{ row.documentName }}</a>
                        <span v-else class="cell-muted">-</span>
                    </td>
                    <td class="action-buttons">
                        <button class="btn-submit" @click="approve(row)" :disabled="busyId === row.id">Approve</button>
                        <button class="btn-danger" @click="openReject(row)" :disabled="busyId === row.id">Reject</button>
                    </td>
                </tr>
                <tr v-if="rows.length === 0">
                    <td colspan="8">No stock-in waiting for approval.</td>
                </tr>
            </tbody>
        </table>

        <div v-if="rejectTarget" class="modal-overlay" @click.self="rejectTarget = null">
            <div class="modal-box">
                <div class="modal header">
                    <h3>Reject Stock-In</h3>
                </div>
                <p>Item: <b>{{ rejectTarget.itemName }}</b> -Qty: {{  rejectTarget.qty }}</p>
                <label class="note-label">
                    Reason
                    <input type="text" v-model="rejectReason" placeholder="Reason for rejection"/>
                </label>
                <p v-if="rejectError" class="error-msg">{{ rejectError }}</p>
                <div class="acction-buttons">
                     <button class="btn-danger" @click="confirmReject" :disabled="busyId === rejectTarget.id">Reject</button>
                     <button class="btn-secondary" @click="rejectTarget = null">Cancel</button>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: 'StockInPending',
    props: {
        token: {type: String, required: true},
    },
    data() {
        return {
            rows:[],
            loadError: '',
            actionError:'',
            busyId:null,
            rejectTarget:null,
            rejectReason:'',
            reportError:'',
        };
    },
    methods: {
        async authFetch(url,options = {}) {
            return fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization: `Bearer ${this.token}`,
                },
            });
        },
        documentUrl(batchId) {
            return `/api/stock-in/${batchId}/document?token=${encodeURIComponent(this.token)}`;
        },
        async loadRows() {
            this.loadError = '';
            try{
                const res = await this.authFetch('/api/stock-in/pending');
                const data = await res.json();
                this.rows = data.rows || [];
            } catch (e) {
                this.loadError = 'Could not reach the server';
            }
        },
        formatDate(iso) {
            if(!iso) return '';
            return new Date(iso).toLocaleDateString();
        },
        formatMoney(n) {
            const num = Number(n) || 0;
            return num.toLocaleString('de-DE');
        },
        async approve(row) {
            this.actionError='';
            this.busyId = row.id;
            try {
                const res = await this.authFetch(`/api/stock-in/${row.id}/approve`, { method: 'POST' });
                const data = await res.json();
                if (!data.ok) {
                    this.actionError = data.error || 'Failed to approve';
                    return;
                }
                await this.loadRows();
            } catch (e) {
                this,this.actionError = 'Cloud not reach the server';
            } finally {
                this.busyId =null;
            }
        },
        openReject(row) {
            this.rejectTarget = row;
            this.rejectReason= '';
            this.rejectError='';
        },

async confirmReject() {
      if (!this.rejectReason.trim()) {
        this.rejectError = 'Please enter a reason.';
        return;
      }
      this.busyId = this.rejectTarget.id;
      try {
        const res = await this.authFetch(`/api/stock-in/${this.rejectTarget.id}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: this.rejectReason.trim() }),
        });
        const data = await res.json();
        if (!data.ok) {
          this.rejectError = data.error || 'Failed to reject';
          return;
        }
        this.rejectTarget = null;
        await this.loadRows();
      } catch (e) {
        this.rejectError = 'Could not reach the server';
      } finally {
        this.busyId = null;
      }
    },
  },
  mounted() {
    this.loadRows();
  },
};
</script>