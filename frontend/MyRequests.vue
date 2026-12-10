<template>
    <div class="page">
        <h2>My Requests</h2>

        <form @submit.prevent="submitRequest" class="new-request-form">
            <h3> New Requests </h3>

            <div v-for="(line, idx) in lines" :key="idx" class="request-line">
                <select v-model.number="line.itemId">
                    <option value="" disabled>Select item</option>
                    <option v-for="it in items" :key="it.id" :value="it.id">
                        {{ it.name }} ({{ it.unitName }})
                    </option>
                </select>
                <input type="number" min="1" v-model.number="line.qty" placeholder="Qty"/>
                 <button type="button" class="btn-remove" @click="removeLine(idx)" v-if="lines.length > 1">✕</button>
            </div>
            <button type="button" class="btn-add" @click="addLine">+ Add item</button>

            <label class="note-label">
                note (optional)
                <input type="text" v-model="note"/>
            </label>

            <button type="submit" class="btn-submit" :disabled="submitting">
                {{ submitting ? 'Submitting...' : 'Submit Request' }}
            </button>
            <p v-if="formError" class="error-msg">{{  formError }}</p>

        </form>
        <h3>My Request History</h3>
        <table class="requests-table">
            <thead>
                <tr><th>ID</th><th>Status</th><th>Created</th><th></th></tr>
            </thead>
            <tbody>
                <tr v-for="r in myRequests" :key="r.id">
                    <td>{{ r.id }}</td>
                    <td>{{ statusLabel(r.status) }}</td>
                    <td>{{ formatDate(r.createAt) }}</td>
                    <td><button class="btn-view" @click="viewDetail(r.id)">View</button></td>
                </tr>
                <tr v-if="myRequests.length === 0">
                    <td colspan="4">No requests yed.</td>
                </tr>
            </tbody>
        </table>

        <div v-if="selectedDetail" class="detail-box">
            <h3> Request #{{ selectedDetail.id }} — {{ statusLabel(selectedDetail.status) }} </h3>
            <p v-if="selectDetail.deptRejectReason" class="error-msg">
                Rejected reason: {{ selectDetail.deptRejectReason }}
            </p>
            <table>
                <thead><tr><th>Item</th><th>Requested</th><th>FulFilled</th></tr></thead>
                <tbody>
                    <tr v-for="it in slectedDetail.item" :key="it.requestItemId"></tr>
                    <td></td>
                </tbody>
            </table>
        </div>



 
    </div>


</template>

<script>

</script>