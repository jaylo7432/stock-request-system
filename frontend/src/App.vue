<template>
  <div v-if="!user" class="center-wrap">
    <Login @login="handleLogin" />
  </div>
  <div v-else>
    <div class="topbar">
      <span>Logged in as {{ user.displayName || user.username }} ({{ user.role }})</span>
      <button class="btn-logout" @click="logout">Log out</button>
    </div>
    <MyRequests :token="token" :user="user" />
  </div>
</template>

<script>
import Login from './Login.vue';
import MyRequests from './MyRequests.vue';

export default {
  name: 'App',
  components: { Login, MyRequests },
  data() {
    return {
      token: localStorage.getItem('token') || null,
      user: JSON.parse(localStorage.getItem('user') || 'null'),
    };
  },
  methods: {
    handleLogin(data) {
      this.token = data.token;
      this.user = data.user;
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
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