<template>
  <div class="page">
    <h2>Categories</h2>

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
        <input type="text" v-model="search" placeholder="Search categories..." class="search-box" />
        <button class="btn-submit" @click="openAddForm">+ Add New</button>
      </div>
    </div>

    <table class="requests-table">
      <thead>
        <tr><th>No.</th><th>Name</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="(c, idx) in pagedItems" :key="c.id">
          <td>{{ (currentPageNum - 1) * pageSize + idx + 1 }}</td>
          <td>{{ c.name }}</td>
          <td><span class="badge" :class="c.active ? 'badge-good' : 'badge-bad'">{{ c.active ? 'Active' : 'Inactive' }}</span></td>
          <td>
                        <button class="btn-submit" @click="openEditForm(c)">Edit</button>
            <button class="btn-danger" @click="confirmDelete(c)">Delete</button>
          </td>
        </tr>
        <tr v-if="pagedItems.length === 0">
          <td colspan="4">No categories found.</td>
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
          <h3>{{ editingItem ? 'Edit Category' : 'Add New Category' }}</h3>
          <button type="button" class="modal-close-btn" @click="closeForm" aria-label="Close">&times;</button>
        </div>
        <form @submit.prevent="submitForm">
          <label class="note-label">
            Name
            <input type="text" v-model.trim="form.name" required />
          </label>
          <label class="toggle-row">
            <span class="toggle-label">
              Status
              <span class="toggle-sub">{{ form.active ? 'Active' : 'Inactive' }}</span>
            </span>
            <span class="switch">
              <input type="checkbox" :checked="form.active === 1" @change="form.active = $event.target.checked ? 1 : 0" />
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
  name: 'Categories',
  props: {
    token: { type: String, required: true },
  },
  data() {
    return {
      allItems: [],
      search: '',
      pageSize: 10,
      currentPageNum: 1,
      showForm: false,
      editingItem: null,
      form: { name: '', active: 1 },
      saving: false,
      formError: '',
    };
  },
  computed: {
    filteredItems() {
      const q = this.search.trim().toLowerCase();
      if (!q) return this.allItems;
      return this.allItems.filter((c) => c.name.toLowerCase().includes(q));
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
    search() { this.currentPageNum = 1; },
    pageSize() { this.currentPageNum = 1; },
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
      const res = await this.authFetch('/api/categories');
      const data = await res.json();
      this.allItems = data.rows || [];
    },
    openAddForm() {
      this.editingItem = null;
      this.form = { name: '', active: 1 };
      this.formError = '';
      this.showForm = true;
    },
    openEditForm(c) {
      this.editingItem = c;
      this.form = { name: c.name, active: c.active ? 1 : 0 };
      this.formError = '';
      this.showForm = true;
    },
    closeForm() {
      this.showForm = false;
    },
    async submitForm() {
      this.formError = '';
      if (!this.form.name) {
        this.formError = 'Name is required.';
        return;
      }
      this.saving = true;
      try {
        const url = this.editingItem ? `/api/categories/${this.editingItem.id}` : '/api/categories';
        const method = this.editingItem ? 'PUT' : 'POST';
        const res = await this.authFetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.form),
        });
        const data = await res.json();
        if (!data.ok) {
          this.formError = data.error || 'Failed to save category';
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
    async confirmDelete(c) {
      if (!window.confirm(`Delete "${c.name}"? This cannot be undone.`)) return;
      try {
        const res = await this.authFetch(`/api/categories/${c.id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!data.ok) {
          alert(data.error || 'Failed to delete category');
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
  },
};
</script>