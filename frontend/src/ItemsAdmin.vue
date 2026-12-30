<template>
  <div class="page">
    <h2>Items</h2>

    <div class="table-toolbar">
      <label class="entries-label">
        Show
        <select v-model.number="pageSize">
          <option :value="10">10</option>
          <option :value="25">25</option>
          <option :value="50">50</option>
          <option :value="9999">All</option>
        </select>
        entries
      </label>
      <div class="toolbar-right">
        <input type="text" v-model="search" placeholder="Search items..." class="search-box" />
        <button class="btn-submit" @click="openAddForm">+ Add New</button>
      </div>
    </div>

    <table class="requests-table">
      <thead>
        <tr>
          <th>No.</th><th>Name</th><th>Qty on Hand</th><th>Unit</th><th>Category</th><th>Creator</th><th>Status</th><th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(it, idx) in pagedItems" :key="it.id">
          <td>{{ (currentPageNum - 1) * pageSize + idx + 1 }}</td>
          <td>{{ it.name }}</td>
          <td>{{ it.qtyOnHand }}</td>
          <td>{{ it.unitName || '-' }}</td>
          <td>{{ it.categoryName || '-' }}</td>
          <td>{{ it.creatorName || '-' }}</td>
          <td><span class="badge" :class="it.active ? 'badge-good' : 'badge-bad'">{{ it.active ? 'Active' : 'Inactive' }}</span></td>
          <td>
            <button class="btn-submit" @click="openEditForm(it)">Edit</button>
            <button class="btn-danger" @click="confirmDelete(it)">Delete</button>
          </td>
        </tr>
        <tr v-if="pagedItems.length === 0">
          <td colspan="8">No items found.</td>
        </tr>
      </tbody>
    </table>

    <div class="pagination" v-if="totalPages > 1">
      <button :disabled="currentPageNum === 1" @click="currentPageNum--">Prev</button>
      <span>Page {{ currentPageNum }} of {{ totalPages }}</span>
      <button :disabled="currentPageNum === totalPages" @click="currentPageNum++">Next</button>
    </div>

        <div v-if="showForm" class="modal-overlay" @click.self="closeForm">
      <div class="modal-box item-form-box">
        <div class="modal-header">
          <h3>{{ editingItem ? 'Edit Item' : 'Add New Item' }}</h3>
          <button type="button" class="modal-close-btn" @click="closeForm" aria-label="Close">&times;</button>
        </div>
        <form @submit.prevent="submitForm">
          <label class="note-label">
            Name
            <input type="text" v-model.trim="form.name" required />
          </label>
          <label class="note-label">
            Category
            <select v-model.number="form.category_id">
              <option :value="null">None</option>
              <option v-for="c in activeCategories" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label class="note-label">
            Unit
            <select v-model.number="form.unit_id" required>
              <option value="" disabled>Select unit</option>
              <option v-for="u in activeUnits" :key="u.id" :value="u.id">{{ u.name }}</option>
            </select>
          </label>
          <label class="note-label">
            Min Stock Alert
            <input type="number" min="0" v-model.number="form.min_stock_alert" />
          </label>
          <label class="toggle-row" v-if="editingItem">
            <span class="toggle-label">
              Active
              <span class="toggle-sub">{{ form.active ? 'Item is available to select' : 'Item is hidden from selection' }}</span>
            </span>
            <span class="switch">
              <input type="checkbox" v-model="form.active" />
              <span class="switch-slider"></span>
            </span>
          </label>

          <div class="action-buttons">
            <button type="submit" class="btn-submit" :disabled="saving">
              {{ saving ? 'Saving...' : 'Save' }}
            </button>
            <button type="button" class="btn-secondary" @click="closeForm">Cancel</button>
          </div>
          <p v-if="formError" class="error-msg">{{ formError }}</p>
        </form>
      </div>
    </div>
  </div>
</template>


<script>
export default {
  name: 'ItemsAdmin',
  props: {
    token: { type: String, required: true },
  },
  data() {
    return {
      allItems: [],
      categories: [],
      units: [],
      search: '',
      pageSize: 10,
      currentPageNum: 1,
      showForm: false,
      editingItem: null,
      form: { name: '', category_id: null, unit_id: '', min_stock_alert: 0, active: true },
      saving: false,
      formError: '',
    };
  },
  computed: {
    activeCategories() {
      return this.categories.filter((c) => c.active);
    },
    activeUnits() {
      return this.units.filter((u) => u.active);
    },
    filteredItems() {
      const q = this.search.trim().toLowerCase();
      if (!q) return this.allItems;
      return this.allItems.filter((it) => it.name.toLowerCase().includes(q));
    },
    totalPages() {
      return Math.max(1, Math.ceil(this.filteredItems.length / this.pageSize));
    },
    pagedItems() {
      const start = (this.currentPageNum - 1) * this.pageSize;
      return this.filteredItems.slice(start, start + this.pageSize);
    },
  },
  watch: {
    search() {
      this.currentPageNum = 1;
    },
    pageSize() {
      this.currentPageNum = 1;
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
      this.allItems = data.rows || [];
    },
    async loadCategories() {
      const res = await this.authFetch('/api/categories');
      const data = await res.json();
      this.categories = data.rows || [];
    },
    async loadUnits() {
      const res = await this.authFetch('/api/units');
      const data = await res.json();
      this.units = data.rows || [];
    },
    openAddForm() {
      this.editingItem = null;
      this.form = { name: '', category_id: null, unit_id: '', min_stock_alert: 0, active: true };
      this.formError = '';
      this.showForm = true;
    },
    openEditForm(it) {
      this.editingItem = it;
      this.form = {
        name: it.name,
        category_id: it.categoryId || null,
        unit_id: it.unitId,
        min_stock_alert: it.minStockAlert || 0,
        active: !!it.active,
      };
      this.formError = '';
      this.showForm = true;
    },
    closeForm() {
      this.showForm = false;
    },
    async submitForm() {
      this.formError = '';
      if (!this.form.name || !this.form.unit_id) {
        this.formError = 'Name and unit are required.';
        return;
      }
      this.saving = true;
      try {
        const url = this.editingItem ? `/api/items/${this.editingItem.id}` : '/api/items';
        const method = this.editingItem ? 'PUT' : 'POST';
        const res = await this.authFetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.form),
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = data.error || 'Failed to save item';
          return;
        }
        this.showForm = false;
        await this.loadItems();
      } catch (e) {
        this.formError = 'Could not reach the server';
      } finally {
        this.saving = false;
      }
    },
    async confirmDelete(it) {
      if (!window.confirm(`Delete "${it.name}"? This cannot be undone.`)) return;
      try {
        const res = await this.authFetch(`/api/items/${it.id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!data.ok) {
          alert(data.error || 'Failed to delete item');
          return;
        }
        await this.loadItems();
      } catch (e) {
        alert('Could not reach the server');
      }
    },
  },
  mounted() {
    this.loadItems();
    this.loadCategories();
    this.loadUnits();
  },
};
</script>