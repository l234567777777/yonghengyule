<template>
  <div class="favorites-page">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>⭐ 我的收藏</h1>
      <span class="header-count">{{ favorites.length }} 个</span>
    </div>

    <!-- 加载中 -->
    <div class="loading-state" v-if="isLoading">正在加载收藏…</div>

    <!-- 收藏列表 -->
    <div class="fav-list" v-else-if="favorites.length">
      <div class="fav-item" v-for="item in favorites" :key="item.id">
        <!-- 缩略图 -->
        <div class="fav-thumb" @click="goDetail(item.id)">
          <img
            v-if="thumbOf(item) && !item._imgError"
            :src="thumbOf(item)"
            :alt="item.title || item.name"
            loading="lazy"
            @error="markImgError(item)"
          >
          <span v-else class="thumb-fallback">{{ initialsOf(item) }}</span>
        </div>

        <!-- 主体信息 -->
        <div class="fav-body" @click="goDetail(item.id)">
          <h3 class="fav-title">{{ item.title || item.name || '未命名资源' }}</h3>
          <p class="fav-desc">{{ descOf(item) }}</p>
          <div class="fav-meta">
            <span class="tag category">{{ categoryLabelOf(item) }}</span>
            <span class="tag time" v-if="item.favoriteTime">收藏于 {{ formatTime(item.favoriteTime) }}</span>
            <span class="tag views" v-if="item.clicks">👁 {{ item.clicks }}</span>
          </div>
        </div>

        <!-- 操作 -->
        <div class="fav-actions">
          <button class="act-btn primary" @click.stop="goDetail(item.id)">查看详情</button>
          <button class="act-btn danger" @click.stop="removeFav(item.id)">取消收藏</button>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div class="empty-state" v-else>
      <span class="empty-icon">📭</span>
      <p>暂无收藏</p>
      <p class="empty-tip" v-if="hasToken">浏览资源时点击星标收藏，数据会自动同步到账号</p>
      <p class="empty-tip" v-else>登录后收藏会自动同步，换设备也不会丢失</p>
      <button class="browse-btn" v-if="hasToken" @click="goHome">去浏览</button>
      <button class="browse-btn" v-else @click="goLogin">去登录</button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onActivated } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../utils/api'

defineOptions({ name: 'Favorites' })

const router = useRouter()
const favorites = ref([])
const isLoading = ref(false)

const CATEGORY_MAP = {
  software: '软件资源',
  learning: '学习资源',
  study: '学习资料',
  movie: '娱乐影视'
}

const hasToken = ref(!!localStorage.getItem('token'))

function categoryLabelOf(item) {
  const c = (item && item.category) || ''
  return CATEGORY_MAP[c] || c || '未分类'
}

function descOf(item) {
  const d = ((item && (item.description || item.desc)) || '').trim()
  return d || '暂无简介'
}

function initialsOf(item) {
  const n = (item && (item.title || item.name)) || '?'
  return n.substring(0, 2).toUpperCase()
}

// 垃圾图片（源站 LOGO / 头像 / 占位图）过滤规则，与详情页保持一致
const GARBAGE_RE = /static\/images|headtxt|comment|avatar|vdimgck|qlogo|userup\/face|default_head_img|loader\.gif|flogo|captcha|\/plus\/|allimg\/19\d{4}\//

function isValidImg(u) {
  return typeof u === 'string' && u.startsWith('http') && !GARBAGE_RE.test(u)
}

// screenshot 可能是：原生数组 / JSON 数组字符串 / 逗号分隔 / 单图 URL
function parseShots(item) {
  if (!item) return []
  const s = item.screenshot || item.poster
  if (!s) return []
  if (Array.isArray(s)) return s.filter(Boolean)
  if (typeof s === 'string' && s.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(s)
      if (Array.isArray(parsed)) return parsed
    } catch (e) { /* 不是 JSON，继续按逗号/单图处理 */ }
  }
  if (typeof s === 'string' && s.includes(',')) return s.split(',').map(x => x.trim())
  return [s]
}

function thumbOf(item) {
  if (!item) return ''
  const shots = parseShots(item).filter(isValidImg)
  if (shots.length) return shots[0]
  return isValidImg(item.icon) ? item.icon : ''
}

function markImgError(item) {
  if (item) item._imgError = true
}

function formatTime(t) {
  const d = new Date(t)
  if (isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function loadFavorites() {
  isLoading.value = true
  hasToken.value = !!localStorage.getItem('token')
  try {
    // 优先从后端拉取（已 JOIN 资源表，返回完整资源对象）
    const res = await api.getFavorites()
    const list = Array.isArray(res) ? res : (res.data || [])
    favorites.value = list.filter(r => r && (r.id || r.resourceId)).map(r => ({
      ...r,
      id: r.id || r.resourceId,
      _imgError: false
    }))
  } catch (e) {
    // 后端失败时回退到本地存储
    const favIds = JSON.parse(localStorage.getItem('favorites') || '[]')
    if (!favIds.length) { favorites.value = []; return }
    try {
      const allResources = await api.getResources()
      const resources = Array.isArray(allResources) ? allResources : (allResources.data || [])
      favorites.value = resources
        .filter(r => favIds.includes(r.id))
        .map(r => ({ ...r, _imgError: false }))
    } catch (e2) {
      console.error('加载收藏失败:', e2)
      favorites.value = []
    }
  } finally {
    isLoading.value = false
  }
}

async function removeFav(id) {
  // 同步到后端
  try { await api.removeFavorite(id) } catch (e) { /* 忽略，保持本地可用 */ }
  // 本地同步
  const favs = JSON.parse(localStorage.getItem('favorites') || '[]')
  const index = favs.indexOf(id)
  if (index > -1) {
    favs.splice(index, 1)
    localStorage.setItem('favorites', JSON.stringify(favs))
  }
  favorites.value = favorites.value.filter(r => r.id !== id)
}

function goDetail(id) {
  if (id) router.push(`/detail/${id}`)
}

function goHome() {
  router.push('/')
}

function goLogin() {
  router.push('/login?redirect=/favorites')
}

onMounted(loadFavorites)
// keep-alive 缓存下返回本页不会触发 onMounted，需要 onActivated 重新拉取
onActivated(loadFavorites)
</script>

<style scoped>
.favorites-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 20px;
}

/* 页面标题 */
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.page-header h1 {
  font-size: 22px;
  color: #e6edf3;
  font-weight: 600;
}

.header-count {
  font-size: 14px;
  color: #8b949e;
}

.loading-state {
  padding: 60px 20px;
  text-align: center;
  color: #8b949e;
  font-size: 15px;
}

/* 收藏列表 */
.fav-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.fav-item {
  display: flex;
  align-items: stretch;
  gap: 16px;
  padding: 14px;
  background: rgba(22, 27, 34, 0.82);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(48, 54, 61, 0.6);
  border-radius: 16px;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s, background 0.2s;
}

.fav-item:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(22, 27, 34, 0.94);
}

/* 缩略图 */
.fav-thumb {
  width: 108px;
  height: 76px;
  flex-shrink: 0;
  border-radius: 12px;
  overflow: hidden;
  background: linear-gradient(135deg, #1f2937, #111827);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.fav-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.thumb-fallback {
  font-size: 20px;
  font-weight: 700;
  color: #8b949e;
  letter-spacing: 1px;
}

/* 主体 */
.fav-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
}

.fav-title {
  font-size: 16px;
  font-weight: 600;
  color: #e6edf3;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.fav-desc {
  font-size: 13px;
  color: #8b949e;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.fav-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 2px;
}

.tag {
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 20px;
  white-space: nowrap;
}

.tag.category {
  color: #60a5fa;
  background: rgba(59, 130, 246, 0.14);
  font-weight: 500;
}

.tag.time,
.tag.views {
  color: #8b949e;
  background: rgba(139, 148, 158, 0.1);
}

/* 操作区 */
.fav-actions {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  flex-shrink: 0;
}

.act-btn {
  padding: 8px 16px;
  border-radius: 20px;
  border: 1px solid transparent;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s;
}

.act-btn.primary {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: #fff;
}

.act-btn.primary:hover {
  opacity: 0.9;
}

.act-btn.danger {
  background: rgba(248, 81, 73, 0.12);
  border-color: rgba(248, 81, 73, 0.35);
  color: #f85149;
}

.act-btn.danger:hover {
  background: rgba(248, 81, 73, 0.2);
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 100px 20px;
  color: #6e7681;
}

.empty-icon {
  font-size: 64px;
  display: block;
  margin-bottom: 20px;
}

.empty-tip {
  font-size: 15px;
  margin-top: 10px;
  margin-bottom: 28px;
}

.browse-btn {
  padding: 14px 36px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  border: none;
  border-radius: 28px;
  font-size: 16px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.2s;
}

.browse-btn:hover {
  opacity: 0.9;
}

/* 响应式 */
@media (max-width: 640px) {
  .fav-item {
    flex-wrap: wrap;
    gap: 12px;
  }

  .fav-thumb {
    width: 78px;
    height: 58px;
  }

  .fav-actions {
    flex-direction: row;
    width: 100%;
  }

  .act-btn {
    flex: 1;
  }
}
</style>
