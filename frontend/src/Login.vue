<template>
    <div class="login-box">
        <img src="/logo.jpg" alt="LaoViet Bank" class="login-logo" />
        <h1>Stock Request System</h1>
        <form @submit.prevent="submit">
            <label>
                Username
                <input type="text" v-model.trim="username" autocomplete="username"/>
            </label>
            <label>
                Password
                <input type="password" v-model="password" autocomplete="current-password">
            </label>
                <button type="submit" :disabled="loading">{{ loading ? 'Logging in...' : 'Log in' }}</button>
            <p v-if="error" class="error-msg">{{ error }}</p>
        </form>
    </div>

</template>

<script>
export default {
    name: 'Login',
    emits: ['login'],
    data() {
        return{
            username:'',
            password:'',
            loading:false,
            error:'',
        };
    },
    methods: {
        async submit() {
            this.error = '';
            this.loading = true;
            try{
                const res = await fetch('/api/login', {
                    method: 'POST',
                    headers: {'Content-Type' : 'application/json'},
                    body: JSON.stringify({username :this.username, password: this.password}),
                });
                const data = await res.json();
                if(!data.ok) {
                    this.error = data.error || 'Login failled';
                    return;
                }
                this.$emit('login', data);
            } catch(e) {
                this.error = 'Could not reach the server';
            } finally{
                this.loading = false;
            }
        },
    },
};

</script>