<template>
  <div class="page">
    <h2>Stock-In — Approved</h2>

    <p v-if="loadError" class="error-msg">{{ loadError }}</p>

    <table class="requests-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Item</th>
          <th>Qty</th>
          <th>Unit Cost</th>
          <th>Submitted By</th>
          <th>Approved By</th>
          <th>Approved At</th>
          <th>Note</th>
          <th>Document</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ formatDate(row.receivedDate) }}</td>
          <td>{{ row.itemName }}</td>
          <td>{{ row.qty }}</td>
          <td>{{ row.unitCost }}</td>
          <td>{{ row.receivedByName || '-' }}</td>
          <td>{{ row.approvedByName || '-' }}</td>
          <td>{{ formatDate(row.approvedAt) }}</td>
          <td>{{ row.note || '-' }}</td>
          <td>
            <a v-if="row.documentName" :href="documentUrl(row.id)" target="_blank" rel="noopener">{{ row.documentName }}</a>
            <span v-else>-</span>
          </td>
        </tr>
        <tr v-if="rows.length === 0">
          <td colspan="9">No approved stock-in yet.</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>


<script>
export default {
    name: 'StockInApproved',
    props: {
        token: { type: String, required: true },
    },
    data() {
        return {
            rows: [],
            loadError:'',
        };
    },
    methods : {
        async authFetch(url, options = {}) {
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
      try {
        const res = await this.authFetch('/api/stock-in/approved');
        const data = await res.json();
        this.rows = data.rows || [];
      } catch (e) {
        this.loadError = 'Could not reach the server';
      }
    },
    formatDate(iso) {
      if (!iso) return '';
      return new Date(iso).toLocaleString();
    },
  },
  mounted() {
    this.loadRows();
  },
};
</script>