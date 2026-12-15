<template>
  <div v-if="!user" class="center-wrap">
    <Login @login="handleLogin" />
  </div>
  <div v-else class="app-root">
    <div class="topbar">
      <span>Logged in as {{ user.displayName || user.username }} ({{ user.role }})</span>
      <button class="btn-logout" @click="logout">Log out</button>
    </div>

    <div class="app-shell">
      <aside class="sidebar">
        <div class="sidebar-title">Stock Request</div>
        <nav class="sidebar-menu">
          <button
            v-for="item in menuItems"
            :key="item.key"
            class="menu-item"
            :class="{ active: currentPage === item.key }"
            @click="currentPage = item.key"
          >
            {{ item.label }}
          </button>
        </nav>
      </aside>

      <main class="content">
        <MyRequests v-if="currentPage === 'myRequests'" :token="token" :user="user" />
        <DeptApproval v-if="currentPage === 'deptApproval'" :token="token" :user="user" />
        <WarehouseFulfillment v-if="currentPage === 'warehouseFulfillment'" :token="token" :user="user" />
      </main>
    </div>
  </div>
</template>

<script>
import Login from './Login.vue';
import MyRequests from './MyRequests.vue';
import DeptApproval from './DeptApproval.vue';
import WarehouseFulfillment from './WarehouseFulfillment.vue';


export default {
  name: 'App',
  components: { Login, MyRequests, DeptApproval, WarehouseFulfillment },
  data() {
    return {
      token: localStorage.getItem('token') || null,
      user: JSON.parse(localStorage.getItem('user') || 'null'),
      currentPage: 'myRequests',
    };
  },
  computed: {
    menuItems() {
      const all = [
        { key: 'myRequests', label: 'My Requests', roles: ['requester', 'dept_head', 'warehouse_staff', 'warehouse_head', 'admin'] },
        { key: 'deptApproval', label: 'Department Approval', roles: ['dept_head', 'admin'] },
        { key: 'warehouseFulfillment', label: 'Warehouse Fulfillment', roles: ['warehouse_staff', 'admin'] },
      ];
      return all.filter((item) => item.roles.includes(this.user.role));
    },
  },
  methods: {
    handleLogin(data) {
      this.token = data.token;
      this.user = data.user;
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      this.currentPage = 'myRequests';
    },
    logout() {
      this.token = null;
      this.user = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    },
  },
};
</script>