<template>
  <div class="app" :class="{ 'light-theme': !isDark }">
    <!-- 顶部导航栏 -->
    <header class="top-nav" v-if="showNav" :class="{ 'nav-solid': scrolled }">
      <div class="nav-content">
        <!-- Logo -->
        <router-link to="/" class="logo-section">
          <img src="/logo.png" alt="Logo" class="logo-img" />
        </router-link>

        <!-- 导航标签 -->
        <nav class="nav-tabs" ref="navTabsRef">
          <!-- 滑动指示器：跟随选中的标签平滑移动（GSAP Flip） -->
          <span class="nav-indicator" ref="navIndicatorRef" aria-hidden="true"></span>
          <router-link
            v-for="tab in navTabs"
            :key="tab.path"
            :to="tab.path"
            class="nav-tab"
            :class="{ active: isActiveTab(tab.path) }"
          >
            {{ tab.name }}
          </router-link>
        </nav>

        <!-- 右侧操作区 -->
        <div class="nav-actions">
          <!-- 天气板块：悬浮显示详情卡片 -->
          <div
            class="weather-widget"
            :class="{ open: weatherOpen }"
            @mouseenter="weatherOpen = true"
            @mouseleave="weatherOpen = false"
          >
            <button class="action-btn weather-btn" @click="weatherOpen = !weatherOpen">
              <span class="weather-icon">{{ weather?.nowIcon || '🌍' }}</span>
              <span class="btn-text weather-text">
                <template v-if="weather">{{ weather.city }} {{ Math.round(weather.nowTemp) }}°</template>
                <template v-else>{{ weatherLoading ? '天气…' : '天气' }}</template>
              </span>
            </button>

            <!-- 下拉详情卡片 -->
            <transition name="wdrop">
              <div class="weather-dropdown" v-if="weatherOpen">
                <template v-if="weather">
                  <div class="wd-head">
                    <span class="wd-city">{{ weather.city }}</span>
                    <span class="wd-time">{{ weather.updatedAt }}更新</span>
                  </div>
                  <div class="wd-now">
                    <div class="wd-temp">{{ Math.round(weather.nowTemp) }}<span class="wd-deg">°</span></div>
                    <div class="wd-now-right">
                      <div class="wd-desc">{{ weather.nowIcon }} {{ weather.nowText }}</div>
                      <div class="wd-range">今日 {{ weather.today.min }}° ~ {{ weather.today.max }}°</div>
                    </div>
                  </div>
                  <div class="wd-grid">
                    <div class="wd-cell">
                      <div class="wd-label">今日气温</div>
                      <div class="wd-value">{{ weather.today.min }}/{{ weather.today.max }}°</div>
                    </div>
                    <div class="wd-cell">
                      <div class="wd-label">明日气温</div>
                      <div class="wd-value">{{ weather.tomorrow.min }}/{{ weather.tomorrow.max }}°</div>
                    </div>
                  </div>
                  <div class="wd-days">
                    <div class="wd-day" v-for="(d, i) in weather.days" :key="i">
                      <span class="wd-day-date">{{ d.label }}</span>
                      <span class="wd-day-icon">{{ d.icon }}</span>
                      <span class="wd-day-temp">{{ d.min }}/{{ d.max }}°</span>
                    </div>
                  </div>
                  <div class="wd-src">数据来源 Open-Meteo</div>
                </template>
                <div class="wd-loading" v-else-if="weatherLoading">天气加载中…</div>
                <div class="wd-loading" v-else>天气获取失败</div>
              </div>
            </transition>
          </div>

          <router-link to="/favorites" class="action-btn" title="收藏">
            <span>⭐</span>
            <span class="btn-text">收藏</span>
          </router-link>
          <router-link v-if="!currentUser" to="/profile" class="action-btn" title="登录">
            <span>👤</span>
            <span class="btn-text">登录/注册</span>
          </router-link>
          <router-link v-else to="/profile" class="action-btn user-btn" :title="currentUser.username">
            <span class="user-avatar">{{ userInitials }}</span>
            <span class="btn-text">{{ currentUser.username }}</span>
          </router-link>
        </div>
      </div>
    </header>

    <!-- 页面内容 -->
    <main class="main-content" :class="{ 'no-nav': !showNav }">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <keep-alive :exclude="['Detail', 'Profile', 'Login', 'Convert']">
            <component :is="Component" />
          </keep-alive>
        </transition>
      </router-view>
    </main>

    <!-- 页脚免责 -->
    <footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-disclaimer">
          ⚠️ <strong>免责声明：</strong>本站为个人资源导航分享站点，所有资源均来自互联网公开收集，仅供学习交流与个人研究使用，请勿用于商业用途。资源版权归原作者及发布平台所有，如涉及版权问题请及时联系删除。本站不对任何因使用本站资源造成的任何后果承担责任。联系邮箱：<a href="mailto:a520@loc.cc" class="footer-link">a520@loc.cc</a>
        </div>
        <div class="footer-copy">
          <span>🔗 友情链接</span>
          <span class="footer-sep">|</span>
          <span>Copyright © {{ new Date().getFullYear() }} a520.cc.cd | Powered by 资源分享导航</span>
        </div>
      </div>
    </footer>

    <!-- 登录过期提示 -->
    <div class="auth-toast" v-if="authExpiredMsg">
      <span class="auth-toast-text">{{ authExpiredMsg }}</span>
      <button class="auth-toast-btn" @click="authExpiredMsg = ''">知道了</button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { slideIndicator } from './utils/anim'

const route = useRoute()
const router = useRouter()

// 30 天未访问 = 自动退出登录
const INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000

const showNav = computed(() => {
  return route.path !== '/login'
})

// 登录过期提示
const authExpiredMsg = ref('')

// 页面滚动状态：控制顶部导航背景
const scrolled = ref(false)
function onScroll() {
  scrolled.value = window.scrollY > 80
}

// 记录本次访问时间（每次进入/切换页面都刷新）
function touchActive() {
  authVersion.value++
  try {
    localStorage.setItem('lastActive', String(Date.now()))
  } catch (e) {}
}

// 启动时检测：超过 30 天没访问 → 清除登录态
function enforceInactivityLogout() {
  const token = localStorage.getItem('token')
  if (!token) return  // 没登录态不处理

  const last = Number(localStorage.getItem('lastActive') || 0)

  // 首次访问 / localStorage 没记录 → 把这一刻当作上次活动时间，不弹过期
  // （常见于：刚登录、清过浏览器数据、首次安装）
  if (!last) {
    touchActive()
    return
  }

  // 刷新活动时间（30 天有活动就当有效）
  touchActive()

  // 真正超过 30 天才视为过期 → 静默清登录态并提示
  if (Date.now() - last > INACTIVITY_MS) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('lastActive')
    authExpiredMsg.value = '登录状态已过期（超过 30 天未访问），请重新登录'
    authVersion.value++
  }
}

// 暴露给登录 / 注册成功后调用，把"这一刻"记成最后活动时间
function markJustLoggedIn() {
  touchActive()
}

// 显式退出登录（个人中心、过期提示）
function doLogout() {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  localStorage.removeItem('lastActive')
  authVersion.value++
}

// 登录态版本号：登录/登出后强制刷新导航栏显示
const authVersion = ref(0)

// 当前登录用户
const currentUser = computed(() => {
  authVersion.value
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')
  } catch {
    return null
  }
})

function onStorageChange(e) {
  if (e.key === 'user' || e.key === 'token') authVersion.value++
}

// 后端返回 401（token 失效/被踢）时也退出登录
function onAuthExpired(e) {
  const hadToken = localStorage.getItem('token')
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  localStorage.removeItem('lastActive')
  authVersion.value++
  if (hadToken) {
    authExpiredMsg.value = (e && e.detail && e.detail.reason === 'inactive')
      ? '登录状态已过期（超过 30 天未访问），请重新登录'
      : '登录已失效，请重新登录'
  }
}

const userInitials = computed(() => {
  return currentUser.value?.username?.substring(0, 2).toUpperCase() || '?'
})

// ==================== 天气板块 ====================
// WMO 天气码 → 中文描述 + 图标
const WMO = {
  0: ['晴', '☀️'], 1: ['晴间多云', '🌤️'], 2: ['多云', '⛅'], 3: ['阴', '☁️'],
  45: ['雾', '🌫️'], 48: ['雾凇', '🌫️'],
  51: ['毛毛雨', '🌦️'], 53: ['毛毛雨', '🌦️'], 55: ['毛毛雨', '🌦️'],
  56: ['冻毛毛雨', '🌧️'], 57: ['冻毛毛雨', '🌧️'],
  61: ['小雨', '🌧️'], 63: ['中雨', '🌧️'], 65: ['大雨', '🌧️'],
  66: ['冻雨', '🌧️'], 67: ['冻雨', '🌧️'],
  71: ['小雪', '🌨️'], 73: ['中雪', '🌨️'], 75: ['大雪', '❄️'], 77: ['雪粒', '🌨️'],
  80: ['阵雨', '🌦️'], 81: ['阵雨', '🌧️'], 82: ['强阵雨', '⛈️'],
  85: ['阵雪', '🌨️'], 86: ['阵雪', '❄️'],
  95: ['雷阵雨', '⛈️'], 96: ['雷阵雨伴冰雹', '⛈️'], 99: ['雷阵雨伴冰雹', '⛈️']
}
function wmoText(code) { return (WMO[code] || ['未知', '🌡️'])[0] }
function wmoIcon(code) { return (WMO[code] || ['未知', '🌡️'])[1] }

// IP 定位失败时的默认城市（随州）
const DEFAULT_LOC = { city: '随州', latitude: 31.6902, longitude: 113.3896 }

const weather = ref(null)
const weatherLoading = ref(false)
const weatherOpen = ref(false)
const WEATHER_CACHE_MS = 30 * 60 * 1000  // 30 分钟缓存

async function loadWeather(force) {
  // 缓存有效期内不重复请求
  try {
    const cached = JSON.parse(localStorage.getItem('weatherCache') || 'null')
    if (!force && cached && Date.now() - cached.ts < WEATHER_CACHE_MS) {
      weather.value = cached.data
      return
    }
  } catch (e) {}

  weatherLoading.value = true
  try {
    // 1) IP 定位拿城市与坐标，失败回退默认城市
    let loc = DEFAULT_LOC
    try {
      const ipRes = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(5000) })
      if (ipRes.ok) {
        const ip = await ipRes.json()
        if (ip && typeof ip.latitude === 'number' && typeof ip.longitude === 'number') {
          loc = { city: ip.city || ip.region || DEFAULT_LOC.city, latitude: ip.latitude, longitude: ip.longitude }
        }
      }
    } catch (e) {}

    // 2) Open-Meteo 取当前天气 + 4 天预报（免费无 key）
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
      `&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min` +
      `&timezone=auto&forecast_days=4`
    const wRes = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!wRes.ok) throw new Error('weather http ' + wRes.status)
    const w = await wRes.json()

    const now = new Date()
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const labels = ['今天', '明天', '后天']
    const days = (w.daily.time || []).map((t, i) => ({
      label: labels[i] || `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))}`,
      icon: wmoIcon(w.daily.weather_code[i]),
      min: Math.round(w.daily.temperature_2m_min[i]),
      max: Math.round(w.daily.temperature_2m_max[i])
    }))

    const data = {
      city: loc.city,
      nowTemp: w.current.temperature_2m,
      nowIcon: wmoIcon(w.current.weather_code),
      nowText: wmoText(w.current.weather_code),
      today: days[0] || { min: '--', max: '--' },
      tomorrow: days[1] || { min: '--', max: '--' },
      days,
      updatedAt: hhmm
    }
    weather.value = data
    localStorage.setItem('weatherCache', JSON.stringify({ ts: Date.now(), data }))
  } catch (e) {
    // 请求失败时兜底用旧缓存
    try {
      const cached = JSON.parse(localStorage.getItem('weatherCache') || 'null')
      if (cached) weather.value = cached.data
    } catch (e2) {}
  } finally {
    weatherLoading.value = false
  }
}

// 导航标签
const navTabs = [
  { name: '主页', path: '/' },
  { name: '软件资源', path: '/category/software' },
  { name: '学习资源', path: '/category/learning' },
  { name: '娱乐影视', path: '/movies' }
]

// 判断当前激活的标签
function isActiveTab(path) {
  if (path === '/') {
    return route.path === '/'
  }
  return route.path.startsWith(path)
}

// ==================== 导航标签滑动指示器（GSAP Flip） ====================
const navTabsRef = ref(null)
const navIndicatorRef = ref(null)

// 把指示器同步到当前激活标签的位置；animate=false 用于首次落位/窗口尺寸变化
function syncNavIndicator(animate = true) {
  const wrap = navTabsRef.value
  if (!wrap) return
  slideIndicator(navIndicatorRef.value, wrap.querySelector('.nav-tab.active'), { animate })
}

// 容器尺寸变化（旋转屏幕、字体加载完成等）时重新贴合，不做动画
let navRO = null
let navRaf = 0
function onNavResize() {
  cancelAnimationFrame(navRaf)
  navRaf = requestAnimationFrame(() => syncNavIndicator(false))
}

// 主题切换
const isDark = ref(true)

const toggleTheme = () => {
  isDark.value = !isDark.value
  if (isDark.value) {
    document.documentElement.classList.remove('light-theme')
    document.body.style.background = '#0d1117'
    document.body.style.color = '#c9d1d9'
  } else {
    document.documentElement.classList.add('light-theme')
    document.body.style.background = '#ffffff'
    document.body.style.color = '#1a1a1a'
  }
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}

onMounted(() => {
  const saved = localStorage.getItem('theme')
  if (saved === 'light') {
    isDark.value = false
    document.documentElement.classList.add('light-theme')
    document.body.style.background = '#ffffff'
    document.body.style.color = '#1a1a1a'
  }

  // 30 天未访问自动退出登录
  enforceInactivityLogout()

  // 天气板块
  loadWeather()

  // 顶部导航滚动变色
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('storage', onStorageChange)
  window.addEventListener('auth-expired', onAuthExpired)

  // 导航滑动指示器：首次无动画落位，之后跟随容器尺寸变化
  nextTick(() => syncNavIndicator(false))
  if (typeof ResizeObserver !== 'undefined') {
    navRO = new ResizeObserver(onNavResize)
    nextTick(() => navTabsRef.value && navRO.observe(navTabsRef.value))
  }
  window.addEventListener('resize', onNavResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('storage', onStorageChange)
  window.removeEventListener('auth-expired', onAuthExpired)
  window.removeEventListener('resize', onNavResize)
  cancelAnimationFrame(navRaf)
  if (navRO) { navRO.disconnect(); navRO = null }
})

// 切换页面时刷新活跃时间 + 同步导航栏登录态
watch(() => route.fullPath, () => {
  touchActive()
})

// 路由变化 → 指示器滑动到新的激活标签
watch(() => route.path, () => {
  nextTick(() => syncNavIndicator(true))
})

// 暴露给非组件作用域（登录、注册、个人中心登出）调用
if (typeof window !== 'undefined') {
  window.__appAuth = {
    markJustLoggedIn,
    doLogout
  }
}
</script>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #0d1117 url('/bg.jpg') center center / 100% auto no-repeat fixed;
  color: #c9d1d9;
  transition: color 0.3s;
}

/* 背景装饰 */
.app::before {
  content: '';
  position: fixed;
  top: -40%;
  right: -20%;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(59, 130, 246, 0.06) 0%, transparent 70%);
  pointer-events: none;
  z-index: 0;
}

.app::after {
  content: '';
  position: fixed;
  bottom: -30%;
  left: -15%;
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(139, 92, 246, 0.05) 0%, transparent 70%);
  pointer-events: none;
  z-index: 0;
}

.app.light-theme::before,
.app.light-theme::after { display: none; }

.app.light-theme { 
  background: #f8fafc;
}
.app.light-theme::before,
.app.light-theme::after { display: none; }

/* 顶部导航栏 */
.top-nav {
  position: sticky;
  top: 0;
  z-index: 100;
  background: transparent;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  transition: background 0.3s, border-color 0.3s, box-shadow 0.3s;
}

/* 页面下滑后：顶部导航变深色 */
.top-nav.nav-solid {
  background: rgba(13, 17, 23, 0.92);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom-color: rgba(255, 255, 255, 0.14);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.35);
}

.light-theme .top-nav {
  background: transparent;
  border-bottom: 1px solid rgba(0, 0, 0, 0.1);
}

.light-theme .top-nav.nav-solid {
  background: rgba(255, 255, 255, 0.92);
  border-bottom-color: rgba(0, 0, 0, 0.12);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
}

/* 登录过期提示条 */
.auth-toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  z-index: 300;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  border-radius: 14px;
  background: rgba(22, 27, 34, 0.96);
  border: 1px solid rgba(245, 158, 11, 0.45);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
  max-width: calc(100vw - 32px);
}

.auth-toast-text {
  font-size: 14px;
  color: #f0f6fc;
}

.auth-toast-btn {
  padding: 6px 16px;
  border: none;
  border-radius: 20px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: #fff;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.nav-content {
  width: 100%;
  padding: 0 0;
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0;
}

/* Logo */
.logo-section {
  display: flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  flex-shrink: 0;
}

.logo-img {
  height: 114px;
  width: auto;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
}

/* 导航标签 */
.nav-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  justify-content: center;
  position: relative;
}

/* 滑动指示器：胶囊背景由它统一绘制，切换时用 GSAP Flip 平移到目标标签 */
.nav-indicator {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 0;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
  border-radius: 50px;
  background: rgba(59, 130, 246, 0.18);
  will-change: transform, width, height;
}

.light-theme .nav-indicator {
  background: rgba(37, 99, 235, 0.1);
}

.nav-tab {
  padding: 8px 20px;
  border-radius: 50px;
  color: #8b949e;
  font-size: 28px;
  font-weight: 600;
  text-decoration: none;
  transition: color 0.2s, background-color 0.2s;
  white-space: nowrap;
  line-height: 1;
  position: relative;
  z-index: 1;
}

.light-theme .nav-tab {
  color: #6b7280;
}

.nav-tab:hover {
  color: #e6edf3;
  background: rgba(255, 255, 255, 0.06);
}

.light-theme .nav-tab:hover {
  color: #1f2937;
  background: rgba(0, 0, 0, 0.04);
}

.nav-tab.active {
  color: #ffffff;
  background: transparent; /* 背景交给滑动指示器绘制，切换时不再瞬间跳变 */
  font-weight: 600;
}

.light-theme .nav-tab.active {
  color: #2563eb;
  background: transparent;
}

/* 右侧操作区 */
.nav-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 50px;
  border: 1px solid transparent;
  background: transparent;
  color: #8b949e;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  text-decoration: none;
  transition: all 0.2s;
  white-space: nowrap;
}

.light-theme .action-btn {
  color: #6b7280;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #c9d1d9;
  border-color: rgba(255, 255, 255, 0.1);
}

.light-theme .action-btn:hover {
  background: rgba(0, 0, 0, 0.04);
  color: #1f2937;
  border-color: rgba(0, 0, 0, 0.08);
}

/* ==================== 天气板块 ==================== */
.weather-widget {
  position: relative;
}

.weather-btn {
  border: none;
  font-family: inherit;
}

.weather-text {
  white-space: nowrap;
}

.weather-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: 280px;
  padding: 16px;
  border-radius: 14px;
  background: rgba(22, 27, 34, 0.96);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  color: #c9d1d9;
  z-index: 1000;
  cursor: default;
}

.wd-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 10px;
}

.wd-city {
  font-size: 15px;
  font-weight: 600;
  color: #e6edf3;
}

.wd-time {
  font-size: 11px;
  color: #8b949e;
}

.wd-now {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.wd-temp {
  font-size: 44px;
  font-weight: 300;
  line-height: 1;
  color: #e6edf3;
}

.wd-deg {
  font-size: 24px;
  vertical-align: top;
}

.wd-now-right {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wd-desc {
  font-size: 14px;
  color: #e6edf3;
}

.wd-range {
  font-size: 12px;
  color: #8b949e;
}

.wd-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 12px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.wd-label {
  font-size: 11px;
  color: #8b949e;
  margin-bottom: 3px;
}

.wd-value {
  font-size: 15px;
  font-weight: 500;
  color: #e6edf3;
}

.wd-days {
  display: flex;
  flex-direction: column;
  padding-top: 10px;
}

.wd-day {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 0;
  font-size: 12px;
}

.wd-day-date {
  color: #8b949e;
  width: 64px;
}

.wd-day-icon {
  font-size: 15px;
}

.wd-day-temp {
  color: #c9d1d9;
}

.wd-src {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 10px;
  color: #6e7681;
  text-align: center;
}

.wd-loading {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: #8b949e;
}

/* 下拉动画 */
.wdrop-enter-active, .wdrop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.wdrop-enter-from, .wdrop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* 页面切换过渡：只动画 opacity / transform（GPU 合成层），
   不触碰 width/height/margin 等会触发布局重排的属性，避免切换卡顿。
   out-in 模式先淡出再淡入，避免两页重叠导致的高度跳变。
   节奏：离开干脆（快、带一点上浮），进入从容（慢、缓出曲线） */
.page-enter-active {
  transition: opacity 0.26s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}

.page-leave-active {
  transition: opacity 0.15s ease;
  will-change: opacity;
}

.page-enter-from {
  opacity: 0;
  transform: translateY(12px);
}

.page-leave-to {
  opacity: 0;
}

/* 尊重系统的"减少动态效果"偏好 */
@media (prefers-reduced-motion: reduce) {
  .page-enter-active,
  .page-leave-active {
    transition: none;
  }
}

/* 浅色主题 */
.light-theme .weather-dropdown {
  background: rgba(255, 255, 255, 0.98);
  border-color: rgba(0, 0, 0, 0.1);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.15);
  color: #374151;
}

.light-theme .wd-city,
.light-theme .wd-desc,
.light-theme .wd-value,
.light-theme .wd-temp {
  color: #111827;
}

.light-theme .wd-range,
.light-theme .wd-time,
.light-theme .wd-label,
.light-theme .wd-day-date,
.light-theme .wd-loading {
  color: #6b7280;
}

.light-theme .wd-day-temp {
  color: #374151;
}

.light-theme .wd-now,
.light-theme .wd-grid,
.light-theme .wd-src {
  border-color: rgba(0, 0, 0, 0.08);
}

.user-btn {
  background: rgba(59, 130, 246, 0.15);
  border-color: rgba(59, 130, 246, 0.3);
}

.user-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  color: white;
}

.btn-text { font-size: 14px; }

/* 页脚 */
.site-footer {
  margin-top: auto;
  padding: 24px 20px 20px;
  background: transparent;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.light-theme .site-footer {
  background: transparent;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
}

.footer-inner {
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  text-align: center;
}

.footer-disclaimer {
  font-size: 13px;
  line-height: 1.7;
  color: #8b949e;
  max-width: 880px;
}

.footer-disclaimer strong { color: #f59e0b; }

.footer-copy {
  font-size: 13px;
  color: #6e7681;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
}

.footer-sep { color: #484f58; }
.footer-link { color: #58a6ff; text-decoration: none; }
.footer-link:hover { text-decoration: underline; }

/* 主内容区 */
.main-content {
  flex: 1;
  position: relative;
  z-index: 1;
  max-width: 1100px;
  margin: 0 auto;
  padding: 28px 20px 60px;
}

/* 响应式 */
@media (max-width: 768px) {
  .nav-content {
    padding: 0 12px;
    height: 50px;
    gap: 10px;
  }

  .logo-img { height: 30px; }

  .nav-tabs {
    gap: 2px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    justify-content: flex-start;
    padding: 0 4px;
  }

  .nav-tabs::-webkit-scrollbar { display: none; }

  .nav-tab {
    padding: 6px 12px;
    font-size: 13px;
  }

  .action-btn {
    padding: 6px 10px;
    font-size: 12px;
  }

  .btn-text { font-size: 12px; }

  .main-content { padding: 16px 12px 48px; }
}

@media (max-width: 480px) {
  .btn-text { display: none; }
  .action-btn { padding: 6px; }
  .nav-tab { padding: 6px 10px; font-size: 12px; }
}
</style>
