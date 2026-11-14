<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-header">
        <div class="logo">📦</div>
        <h1>永恒资源导航</h1>
        <p>登录后同步收藏数据</p>
      </div>

      <div class="form-group">
        <input
          v-model="form.username"
          type="text"
          placeholder="用户名（字母开头，至少 5 位）"
          class="form-input"
          autocomplete="username"
          @input="form.username = form.username.toLowerCase().replace(/[^a-z0-9]/g, '')"
          @keyup.enter="handleLogin"
        >
      </div>

      <div class="form-group">
        <input
          v-model="form.password"
          type="password"
          placeholder="密码（6-12 位）"
          class="form-input"
          autocomplete="current-password"
          @keyup.enter="handleLogin"
        >
      </div>

      <button class="submit-btn" @click="handleLogin" :disabled="loading">
        {{ loading ? '登录中...' : '登录' }}
      </button>

      <p class="switch-text">
        还没有账号？<a @click="showRegister = true">立即注册</a>
      </p>
    </div>

    <!-- 注册弹窗 -->
    <div class="modal" v-if="showRegister" @click.self="showRegister = false">
      <div class="modal-card">
        <h3>注册账号</h3>

        <input
          v-model="regForm.username"
          type="text"
          placeholder="用户名"
          class="form-input"
          autocomplete="username"
          @input="onRegUsernameInput"
          @blur="checkUsernameAvailable"
        >
        <p class="field-hint" :class="nameStatus" v-if="nameHint">{{ nameHint }}</p>

        <input v-model="regForm.password" type="password" placeholder="密码（6-12 位）" class="form-input" autocomplete="new-password">
        <input
          v-model="regForm.confirmPassword"
          type="password"
          placeholder="确认密码"
          class="form-input"
          autocomplete="new-password"
          @keyup.enter="handleRegister"
        >

        <p class="rule-tip">用户名：字母开头 + 字母/数字，至少 5 位，不区分大小写（自动转小写）；密码 6-12 位。</p>

        <button class="submit-btn" @click="handleRegister" :disabled="loading || nameStatus === 'checking'">
          {{ loading ? '注册中...' : '注册' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../utils/api'

defineOptions({ name: 'Login' })

const route = useRoute()
const router = useRouter()

const form = ref({ username: '', password: '' })
const regForm = ref({ username: '', password: '', confirmPassword: '' })
const loading = ref(false)
const showRegister = ref(false)

// 用户名规则：字母开头 + 字母/数字，至少 5 位（统一小写）
const USERNAME_MIN = 5

function validateUsername(name) {
  if (!name) return '用户名不能为空'
  if (!/^[a-z]/.test(name)) return '用户名必须以字母开头'
  if (/[^a-z0-9]/.test(name)) return '用户名只能包含字母和数字'
  if (name.length < USERNAME_MIN) return `用户名至少 ${USERNAME_MIN} 个字符`
  return ''
}

function validatePassword(pwd) {
  if (!pwd) return '密码不能为空'
  if (pwd.length < 6 || pwd.length > 12) return '密码长度需在 6-12 位之间'
  return ''
}

// 注册用户名实时状态
const nameStatus = ref('')   // '' | 'checking' | 'ok' | 'error'
const nameHint = ref('')

function onRegUsernameInput() {
  regForm.value.username = regForm.value.username.toLowerCase().replace(/[^a-z0-9]/g, '')
  nameStatus.value = ''
  nameHint.value = ''
}

// 失焦时检测用户名是否重复
async function checkUsernameAvailable() {
  const name = (regForm.value.username || '').trim().toLowerCase()
  if (!name) return
  const err = validateUsername(name)
  if (err) {
    nameStatus.value = 'error'
    nameHint.value = err
    return
  }
  nameStatus.value = 'checking'
  nameHint.value = '正在检测用户名是否可用…'
  try {
    const res = await api.checkUsername(name)
    if (res && res.available) {
      nameStatus.value = 'ok'
      nameHint.value = '✅ 该用户名可用'
    } else {
      nameStatus.value = 'error'
      nameHint.value = '❌ 该用户名已被注册'
    }
  } catch (e) {
    nameStatus.value = ''
    nameHint.value = '检测失败，请稍后再试'
  }
}

async function handleLogin() {
  const username = (form.value.username || '').trim().toLowerCase()
  const pwdError = validatePassword(form.value.password)
  if (!username || pwdError) {
    alert(pwdError || '请填写完整信息')
    return
  }

  loading.value = true
  try {
    const data = await api.login({ username, password: form.value.password })
    if (data.token) {
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      localStorage.setItem('lastActive', String(Date.now()))
      const redirect = route.query.redirect || '/'
      router.replace(redirect)
    }
  } catch (error) {
    alert('登录失败：' + error.message)
  } finally {
    loading.value = false
  }
}

async function handleRegister() {
  const username = (regForm.value.username || '').trim().toLowerCase()

  // 1) 用户名格式
  const nameError = validateUsername(username)
  if (nameError) {
    nameStatus.value = 'error'
    nameHint.value = nameError
    return
  }
  // 2) 密码长度
  const pwdError = validatePassword(regForm.value.password)
  if (pwdError) {
    alert(pwdError)
    return
  }
  // 3) 两次密码一致
  if (regForm.value.password !== regForm.value.confirmPassword) {
    alert('两次密码不一致')
    return
  }

  loading.value = true
  try {
    // 4) 提交前再查一次重，避免并发注册撞名
    try {
      const chk = await api.checkUsername(username)
      if (chk && chk.available === false) {
        nameStatus.value = 'error'
        nameHint.value = '❌ 该用户名已被注册'
        return
      }
    } catch (e) { /* 查重失败不阻断，交给后端兜底 */ }

    const data = await api.register({ username, password: regForm.value.password })
    if (data && data.token) {
      // 注册成功直接登录
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user || { username }))
      localStorage.setItem('lastActive', String(Date.now()))
      showRegister.value = false
      const redirect = route.query.redirect || '/'
      router.replace(redirect)
      return
    }
    alert('注册成功，请登录')
    showRegister.value = false
    form.value.username = username
    form.value.password = ''
    regForm.value = { username: '', password: '', confirmPassword: '' }
    nameStatus.value = ''
    nameHint.value = ''
  } catch (error) {
    alert('注册失败：' + error.message)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: #0d1117;
}

.login-card {
  width: 100%;
  max-width: 400px;
  background: #161b22;
  border-radius: 24px;
  padding: 40px 32px;
  border: 1px solid #21262d;
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.logo {
  font-size: 56px;
  margin-bottom: 16px;
}

.login-header h1 {
  font-size: 24px;
  color: #e6edf3;
  margin-bottom: 8px;
  font-weight: 600;
}

.login-header p {
  color: #8b949e;
  font-size: 15px;
}

.form-group {
  margin-bottom: 16px;
}

.form-input {
  width: 100%;
  padding: 16px 18px;
  background: #1c2128;
  border: 1px solid #30363d;
  border-radius: 14px;
  color: #e6edf3;
  font-size: 16px;
  outline: none;
  transition: border-color 0.2s;
}

.form-input:focus {
  border-color: #3b82f6;
}

.form-input::placeholder {
  color: #6e7681;
}

.submit-btn {
  width: 100%;
  padding: 16px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  border: none;
  border-radius: 14px;
  font-size: 17px;
  font-weight: 500;
  cursor: pointer;
  margin-top: 10px;
  transition: opacity 0.2s;
}

.submit-btn:disabled {
  opacity: 0.6;
}

.submit-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.switch-text {
  margin-top: 24px;
  text-align: center;
  color: #8b949e;
  font-size: 15px;
}

.switch-text a {
  color: #3b82f6;
  cursor: pointer;
}

/* 弹窗 */
.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 200;
}

.modal-card {
  width: 100%;
  max-width: 400px;
  background: #161b22;
  border-radius: 24px;
  padding: 32px;
  border: 1px solid #21262d;
}

.modal-card h3 {
  color: #e6edf3;
  margin-bottom: 24px;
  text-align: center;
  font-size: 20px;
  font-weight: 600;
}

.modal-card .form-input {
  margin-bottom: 14px;
}

/* 用户名检测提示 */
.field-hint {
  margin: -6px 0 12px;
  padding-left: 2px;
  font-size: 13px;
  line-height: 1.4;
}

.field-hint.ok { color: #3fb950; }
.field-hint.error { color: #f85149; }
.field-hint.checking { color: #8b949e; }

.rule-tip {
  margin: -4px 0 14px;
  font-size: 12px;
  color: #6e7681;
  line-height: 1.6;
}
</style>