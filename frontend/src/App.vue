<template>
  <div v-if="!user" class="center-wrap">
    <Login @login="handleLogin" />
  </div>

  <div v-else class="app-root">
    <div class="topbar">
      <div class="topbar-brand">
        <img src="/logo.jpg" alt="LaoViet Bank" class="topbar-logo" />
        <span class="topbar-title">Stock Request System</span>
      </div>
      <div class="topbar-right">
        <span>Logged in as {{ user.displayName || user.username }} ({{ user.role }})</span>
        <button class="btn-logout" @click="logout">Log out</button>
      </div>
    </div>

    <div class="app-shell">
      <aside class="sidebar">
        <div class="sidebar-title">Stock Request</div>
        <nav class="sidebar-menu">
          <div v-for="group in visibleGroup" :key="group.key" class="menu-group">
            <button class="menu-group-header" @click="toggleGroup(group.key)">
              <span>{{ group.label }}</span>
              <span class="menu-caret" :class="{ open: openGroup[group.key] }">▸</span>
            </button>
            <transition name="menu-expand">
              <div v-if="openGroup[group.key]" class="menu-subitems">
                <button
                v-for="item in group.items"
                :key="item.key"
                class="menu-item sub"
                :class="{active: currentPage === item.key}"
                @click="currentPage = item.key"
                >
                {{ item.label }}
                </button>
              </div>
            </transition>
          </div>
        </nav>
      </aside>
      <main class="content">
        <transition name="fade-page" mode="out-in">
          <MyRequests v-if="currentPage === 'myRequests'" key="myRequests" :token="token" :user="user" />
          <DeptApproval v-else-if="currentPage === 'deptApproval'" key="deptApproval" :token="token" :user="user" />
          <WarehouseFulfillment v-else-if="currentPage === 'warehouseFulfillment'" key="warehouseFulfillment" :token="token" :user="user" />
          <WarehouseConfirm v-else-if="currentPage === 'warehouseConfirm'" key="warehouseConfirm" :token="token" :user="user" />
          <Pickup v-else-if="currentPage === 'pickup'" key="pickup" :token="token" :user="user" />
          <ItemsAdmin v-else-if="currentPage === 'mdItems'" key="mdItems" :token="token" />
          <StockIn v-else-if="currentPage === 'stockInCreate'" key="stockInCreate" :token="token" />
          <StockInPending v-else-if="currentPage === 'stockInPending'" key="stockInPending" :token="token" />
          <Categories v-else-if="currentPage === 'mdCategories'" key="mdCategories" :token="token" />
          <Units v-else-if="currentPage === 'mdUnits'" key="mdUnits" :token="token" />
          <RequisitionDoc v-else-if="currentPage === 'requisitionDoc'" key="requisitionDoc" :token="token" />
          <StockInApproved v-else-if="currentPage === 'stockInApproved'" key="stockInApproved" :token="token" />
          <StockInRejected v-else-if="currentPage === 'stockInRejected'" key="stockInRejected" :token="token" />
           <QuarterlySummary v-else-if="currentPage === 'quarterlySummary'" key="quarterlySummary" :token="token" :user="user" />
          <div v-else key="blank"></div>
        </transition>
      </main>
    </div>
  </div>

  <button class="theme-toggle" @click="toggleTheme" :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'">
    {{ isDark ? '☀️' : '🌙' }}
  </button>
</template>

<script>
import Login from './Login.vue';
import MyRequests from './MyRequests.vue';
import DeptApproval from './DeptApproval.vue';
import WarehouseFulfillment from './WarehouseFulfillment.vue';
import WarehouseConfirm from './WarehouseConfirm.vue';
import Pickup from './Pickup.vue';
import ItemsAdmin from './ItemsAdmin.vue';
import StockIn from './StockIn.vue';
import StockInPending from './StockInPending.vue';
import Categories from './Categories.vue';
import Units from './Units.vue';
import RequisitionDoc from './RequisitionDoc.vue';
import StockInApproved from './StockInApproved.vue';
import StockInRejected from './StockInRejected.vue';
import QuarterlySummary from './QuarterlySummary.vue';




export default {
  name: 'App',
  components: {Login, MyRequests, DeptApproval,WarehouseFulfillment,WarehouseConfirm,ItemsAdmin,StockIn,StockInPending,Categories,Units,RequisitionDoc,StockInApproved,StockInRejected,Pickup,QuarterlySummary},
  data(){
    return{
      token: localStorage.getItem('token') || null,
      user:JSON.parse(localStorage.getItem('user') || 'null'),
      currentPage:'myRequests',
      isDark: false,
      openGroup: { equipmentRequest: true},
      groups: [
        {
          key:'masterData',
          label: 'Master Data Management',
          roles: ['admin'],
          items:[
            {key: 'mdItems', label:'Items', built:false},
            { key: 'mdCategories', label: 'Categories', built: false },
            { key: 'mdUnits', label: 'Units', built: false },
            { key: 'mdDepartments', label: 'Departments', built: false },
            { key: 'mdBranches', label: 'Branches', built: false },
          ],
        },
        {
          key:'stockIn',
          label:'Stock-In Management',
          roles: ['admin', 'warehouse_staff', 'warehouse_head'],
          items:[
            { key: 'stockInCreate', label: 'New Stock-In', built: true, roles: ['admin', 'warehouse_staff'] },
            { key: 'stockInPending', label: 'Pending Approval', built: true, roles: ['admin', 'warehouse_head'] },
            { key: 'stockInApproved', label: 'Approved', built: true },
            { key: 'stockInRejected', label: 'Rejected', built: true },
          ],
        },
        {
          key: 'equipmentRequest',
          label:'Equiment Request',
          roles: ['requester','dept_head','warehouse_staff','warehouse_head','picker','admin'],
          items: [
            {key: 'myRequests', label:'Create Request', built:true, roles:['requester','dept_head','warehouse_staff','admin']},
            { key: 'deptApproval', label: 'Pending Approval', built: true, roles: ['dept_head', 'admin'] },
            { key: 'warehouseFulfillment', label: 'Fulfillment', built: true, roles: ['warehouse_staff', 'admin'] },
            { key: 'warehouseConfirm', label: 'Final Confirmation', built: true, roles: ['warehouse_head', 'admin'] },
            { key: 'pickup', label: 'Pickup', built: true, roles: ['picker', 'admin'] },
            { key: 'requisitionDoc', label: 'Requisition Document', built: false },
          ],
        },
        {
          key: 'reports',
          label:'Reports',
          roles: ['admin', 'warehouse_head'],
          items:[
            {key: 'quarterlySummary', label:'Quarterly Summary', built:true },
            {key: 'stockInReport', label:'Stock-In Report', built:false },
            {key:'stockQtyreport', label: 'Stock Quantity Report', built:false},
          ],
        },
        {
          key: 'userManagement',
          label: 'User Management',
          roles:['admin'],
          items:[
            { key: 'userRegister', label: 'Register User', built: false },
            { key: 'userGroups', label: 'User Groups', built: false },
          ],
        },
      ],
    };
  },

  computed:{
    visibleGroup() {
      return this.groups
      .filter((g) => g.roles.includes(this.user.role))
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => (it.roles || g.roles).includes(this.user.role)),
      }))
      .filter((g) => g.items.length > 0);
    },
  },

  methods:{
    toggleGroup(key) {
      this.openGroup[key] = !this.openGroup[key];
    },
    toggleTheme() {
      this.isDark = !this.isDark;
      document.documentElement.classList.toggle('dark', this.isDark);
      localStorage.setItem('theme', this.isDark ? 'dark' : 'light');
    },
    getDefaultPage(role) {
      for (const group of this.groups) {
        if (!group.roles.includes(role)) continue;
        for (const item of group.items) {
          if (item.built === false) continue;
          const itemRoles = item.roles || group.roles;
          if (itemRoles.includes(role)) {
            return item.key;
          }
        }
      }
      return 'myRequests';
    },
    handleLogin(data){
      this.token = data.token;
      this.user = data.user;
      localStorage.setItem('token',data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      this.currentPage = this.getDefaultPage(data.user.role);
    },
    logout(){
      this.token = null;
      this.user = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    },
  },
  created() {
    if (this.user) {
      this.currentPage = this.getDefaultPage(this.user.role);
    }
    this.isDark = localStorage.getItem('theme') === 'dark';
    document.documentElement.classList.toggle('dark', this.isDark);
  },
};
</script>
