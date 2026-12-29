<template>
  <div class="page">
    <h2>Quarterly Summary Report</h2>

    <div class="table-toolbar">
      <label class="entries-label">
        Year
        <select v-model.number="year" @change="loadSummary">
          <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
        </select>
      </label>
    </div>

    <table class="requests-table">
        <thead>
            <tr>
                <th>Quarter</th>
                <th>Stock-In Count</th>
                <th>Total Qty</th>
                <th>Total Value</th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="row  in summaryRows" :key="row.quarter" @click="viewDetail(row.quarter)" style="cursor: pointer;">
                <td><span class="badge badge-pending">Q{{ row.quarter }}</span></td>
                <td>{{ row.count }}</td>
                <td>{{ formatQty(row.totalQty) }}</td>
                <td>{{ formatNumber(row.totalValue) }}</td>
            </tr>
            <tr v-if="summaryRows.length === 0">
                <td colspan="4">No approved stock-in for this year.</td>
            </tr>
        </tbody>
        <tfoot v-if="summaryRows.length > 0">
          <tr>
          <td>Total ({{ year }})</td>
          <td>{{ totalCount }}</td>
          <td>{{ formatQty(totalQty) }}</td>
          <td>{{ formatNumber(totalValue) }}</td>
        </tr>
      </tfoot>
    </table>

    <div v-if="selectedQuarter" class="modal-overlay" @click.self="selectedQuarter = null">
        <div class="modal-box modal-box-wide">
            <div class="modal-header">
               <h3>Q{{ selectedQuarter }} {{ year }} - Stock-In Detail </h3>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Date</th><th>Item</th><th>Qty</th><th>Unit Cost</th><th>value</th><th>Importer</th>
                    </tr>
                </thead>
                <tbody>
                    <tr  v-for="row in detailRows" :key="row.id">
                        <td> {{ formatDate(row.receivedDate) }}</td>
                        <td>{{ row.itemName }}</td>
                        <td>{{ formatQty(row.qty) }}</td>
                        <td>{{ formatNumber(row.unitCost) }}</td>
                        <td>{{ formatNumber(row.value) }}</td>
                        <td>{{ row.importerName || '-' }}</td>

                    </tr>
                    <tr v-if="detailRows.length === 0">
                        <td colspan="6">No record.</td>
                    </tr>
                </tbody>
            </table>

            <div class="action-buttons">
                <button class="btn-secondary" @click="selectedQuarter = null">Close</button>
            </div>
        </div>
    </div>
</div>
</template>

<script>
export default {
    name: 'QuarterlySummary',
    props:{
        token: {type: String,required : true},
        user: {type: Object , required:true},
    },
    data() {
        const currentYear = new Date().getFullYear();
        return {
            year: currentYear,
            yearOptions: [currentYear -2, currentYear -1,currentYear,currentYear + 1],
            summaryRows: [],
            selectedQuarter: null,
            detailRows: [],
        };
    },
    computed:{
        totalCount() {
            return this.summaryRows.reduce((sum,r) => sum + r.count,0);
        },
        totalQty() {
            return this.summaryRows.reduce((sum, r) => sum + r.totalQty, 0);
        },
        totalValue() {
            return this.summaryRows.reduce((sum,r) => sum + r.totalValue,0);
        },
    },
    methods: {
        async authFetch(url, options = {}) {
            return fetch(url,{
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization:`Bearer ${this.token}`,
                },
            });
        },
        async loadSummary() {
            const res = await this.authFetch(`/api/reports/quarterly-summary?year=${this.year}`);
            const data = await res.json();
            this.summaryRows = data.rows || [];
        },
        async viewDetail(quater){
            this.selectedQuarter = quater;
            const res = await this.authFetch(`/api/reports/quarterly-summary/detail?year=${this.year}&quarter=${quater}`);
            const data = await res.json();
            this.detailRows = data.rows || [];
        },
        formatQty(n) {
            if (n == null) return '0';
            return Number(n).toLocaleString('de-DE');
        },
        formatNumber(n) {
            if (n == null) return '0';
            return Number(n).toLocaleString('de-DE', { maximumFractionDigits: 2 });
        },
        formatDate(iso) {
            if (!iso) return '';
            return new Date(iso).toLocaleDateString();
        },
    },
    mounted() {
        this.loadSummary();
    },
};
</script>