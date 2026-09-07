<template>
  <div class="detail" v-if="resource">
    <!-- 返回按钮（右侧，无箭头） -->
    <div class="back-section">
      <button class="back-btn" @click="goBack">返回</button>
    </div>

    <!-- 资源信息卡 -->
    <div class="info-card">
      <div class="info-icon" :style="{ background: gradient }">
        {{ initials }}
      </div>
      <div class="info-content">
        <h1 class="info-title">{{ resource.title || resource.name }}</h1>
        <div class="info-tags">
          <span class="tag category">{{ categoryLabel }}</span>
          <span class="tag views">👁 {{ resource.views || resource.clicks || 0 }}</span>
        </div>
      </div>
    </div>

    <!-- 资源介绍 -->
    <div class="section-card">
      <h3 class="section-title">📝 资源介绍</h3>
      <p class="section-content">{{ resource.description || resource.desc || '暂无介绍' }}</p>
    </div>

    <!-- 应用截图（支持多图） -->
    <div class="section-card" v-if="screenshots.length">
      <h3 class="section-title">📸 应用截图</h3>
      <div class="screenshots">
        <img v-for="(src, i) in screenshots" :key="i" :src="src" class="screenshot" alt="截图" loading="lazy">
      </div>
    </div>

    <!-- 下载地址（收藏按钮内嵌标题行右侧） -->
    <div class="section-card">
      <div class="download-header">
        <h3 class="section-title">📥 下载地址</h3>
        <button class="fav-inline" :class="{ active: isFav }" @click="toggleFav">
          {{ isFav ? '⭐ 已收藏' : '☆ 收藏' }}
        </button>
      </div>
      <template v-if="panLinks.length">
        <div class="download-list">
          <a
            v-for="(link, index) in panLinks"
            :key="index"
            :href="link.url"
            target="_blank"
            class="download-item"
          >
            <div class="download-icon" :style="{ background: link.gradient }">
              {{ link.name.charAt(0) }}
            </div>
            <div class="download-info">
              <span class="download-name">{{ link.name }}</span>
              <span class="download-url">{{ truncateUrl(link.url) }}</span>
            </div>
            <span class="download-btn">下载</span>
          </a>
        </div>
      </template>
      <p v-else class="no-download">暂无下载地址</p>
    </div>
  </div>

  <div class="loading" v-else>
    <div class="spinner"></div>
    <p>加载中...</p>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../utils/api'

defineOptions({ name: 'Detail' })

const route = useRoute()
const router = useRouter()
const resource = ref(null)

const categoryMap = {
  software: '软件资源',
  learning: '学习资源',
  study: '学习资料',
  movie: '娱乐影视'
}

const categoryLabel = computed(() => {
  const cat = resource.value?.category || ''
  return categoryMap[cat] || cat
})

const initials = computed(() => {
  const name = resource.value?.title || resource.value?.name || '?'
  return name.substring(0, 2).toUpperCase()
})

const gradient = computed(() => {
  const colors = [
    ['#3b82f6', '#2563eb'],
    ['#10b981', '#059669'],
    ['#8b5cf6', '#7c3aed'],
    ['#f59e0b', '#d97706']
  ]
  const index = (resource.value?.id || '').length % colors.length
  const [c1, c2] = colors[index]
  return `linear-gradient(135deg, ${c1}, ${c2})`
})

// 支持多张截图（字符串、JSON字符串数组、或原生数组）
const screenshots = computed(() => {
  if (!resource.value) return []
  const s = resource.value.screenshot
  if (!s) return []
  if (Array.isArray(s)) return s.filter(Boolean)
  // 尝试解析 JSON 字符串（D1 兼容存储格式）
  if (typeof s === 'string' && s.startsWith('[')) {
    try {
      const parsed = JSON.parse(s)
      if (Array.isArray(parsed)) return parsed.filter(x => x && typeof x === 'string' && x.startsWith('http'))
    } catch(e) { /* 不是有效 JSON，走下面的逗号分割 */ }
  }
  // 逗号分隔的多图
  if (typeof s === 'string' && s.includes(',')) {
    return s.split(',').map(x => x.trim()).filter(x => x.startsWith('http') && !/static\/images|headtxt|comment|avatar|vdimgck|qlogo|userup\/face|default_head_img|loader\.gif|logo|flogo|captcha|\/plus\/|allimg\/19\d{4}\//.test(x))
  }
  // 单图：过滤掉垃圾图片
  const single = String(s).trim()
  if (single.startsWith('http') && !/static\/images|headtxt|comment|avatar|vdimgck|qlogo|userup\/face|default_head_img|loader\.gif|logo|flogo|captcha|\/plus\/|allimg\/19\d{4}\//.test(single)) {
    return [single]
  }
  return []
})

const panLinks = computed(() => {
  if (!resource.value) return []
  let raw = resource.value.panLinks
  // 兼容 D1 存储的 JSON 字符串
  if (typeof raw === 'string' && raw.startsWith('[')) {
    try { raw = JSON.parse(raw) } catch(e) { /* 不是有效JSON */ }
  }
  if (raw && Array.isArray(raw) && raw.length) {
    return raw.map((link, i) => ({
      ...link,
      url: link.url || link.link || '',
      gradient: getLinkGradient(i)
    }))
  }
  // 兼容旧格式
  const links = []
  const panTypes = ['baidu', 'lanzou', 'quark', 'xunlei', '123pan', 'yidong']
  const panNames = {
    baidu: '百度网盘',
    lanzou: '蓝奏云',
    quark: '夸克网盘',
    xunlei: '迅雷云盘',
    '123pan': '123网盘',
    yidong: '移动云盘'
  }
  panTypes.forEach((type, i) => {
    if (resource.value[type]) {
      links.push({
        name: panNames[type] || type,
        url: resource.value[type],
        gradient: getLinkGradient(i)
      })
    }
  })
  return links
})

const primaryLink = computed(() => panLinks.value[0])

const isFav = computed(() => {
  const favs = JSON.parse(localStorage.getItem('favorites') || '[]')
  return favs.includes(resource.value?.id)
})

function getLinkGradient(index) {
  const gradients = [
    'linear-gradient(135deg, #3b82f6, #2563eb)',
    'linear-gradient(135deg, #10b981, #059669)',
    'linear-gradient(135deg, #8b5cf6, #7c3aed)',
    'linear-gradient(135deg, #f59e0b, #d97706)',
    'linear-gradient(135deg, #ef4444, #dc2626)',
    'linear-gradient(135deg, #06b6d4, #0891b2)'
  ]
  return gradients[index % gradients.length]
}

function truncateUrl(url) {
  if (!url) return ''
  return url.length > 40 ? url.substring(0, 40) + '...' : url
}

async function loadResource() {
  try {
    const res = await api.getResource(route.params.id)
    resource.value = res.data || res
  } catch (error) {
    console.error('加载失败:', error)
  }
}

function goBack() {
  router.back()
}

function toggleFav() {
  if (!resource.value) return
  const favs = JSON.parse(localStorage.getItem('favorites') || '[]')
  const index = favs.indexOf(resource.value.id)
  if (index > -1) {
    favs.splice(index, 1)
  } else {
    favs.push(resource.value.id)
  }
  localStorage.setItem('favorites', JSON.stringify(favs))
}

onMounted(loadResource)
</script>

<style scoped>
.detail {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
  min-height: 100vh;
  /* 透明背景，露出页面星空背景 */
  background: transparent;
}

/* 返回区域 —— 右对齐 */
.back-section {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 16px;
}

.back-btn {
  display: flex;
  align-items: center;
  background: none;
  border: none;
  color: #8b949e;
  font-size: 14px;
  cursor: pointer;
  padding: 8px 16px;
  border-radius: 8px;
  transition: color 0.2s, background 0.2s;
}

.back-btn:hover {
  color: #c9d1d9;
  background: rgba(255, 255, 255, 0.05);
}

/* 信息卡 —— 毛玻璃 */
.info-card {
  display: flex;
  align-items: center;
  padding: 24px;
  background: rgba(22, 27, 34, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-radius: 20px;
  margin-bottom: 16px;
  border: 1px solid rgba(48, 54, 61, 0.6);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25);
}

.info-icon {
  width: 72px;
  height: 72px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  font-weight: bold;
  color: white;
  margin-right: 20px;
  flex-shrink: 0;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
}

.info-content {
  flex: 1;
  min-width: 0;
}

.info-title {
  font-size: 20px;
  font-weight: 600;
  color: #e6edf3;
  margin-bottom: 12px;
  word-break: break-all;
}

.info-tags {
  display: flex;
  gap: 10px;
}

.tag {
  font-size: 13px;
  padding: 4px 12px;
  border-radius: 6px;
}

.tag.category {
  color: #3b82f6;
  background: rgba(59, 130, 246, 0.15);
}

.tag.views {
  color: #8b949e;
  background: rgba(33, 38, 45, 0.8);
}

/* 内容卡片 —— 毛玻璃 */
.section-card {
  background: rgba(22, 27, 34, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  padding: 20px;
  border-radius: 16px;
  margin-bottom: 16px;
  border: 1px solid rgba(48, 54, 61, 0.6);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #e6edf3;
  margin-bottom: 14px;
}

.section-content {
  color: #c9d1d9;
  line-height: 1.8;
  font-size: 15px;
}

/* 多图展示 */
.screenshots {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.screenshot {
  width: 100%;
  border-radius: 12px;
  margin-top: 10px;
}

/* 下载区域头部（标题 + 收藏） */
.download-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.download-header .section-title {
  margin-bottom: 0;
}

.fav-inline {
  font-size: 13px;
  padding: 6px 16px;
  border-radius: 20px;
  border: 1px solid #30363d;
  background: rgba(28, 33, 40, 0.9);
  color: #8b949e;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  flex-shrink: 0;
}

.fav-inline:hover {
  border-color: #f59e0b;
  color: #f59e0b;
}

.fav-inline.active {
  background: rgba(245, 158, 11, 0.15);
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.3);
}

/* 无下载提示 */
.no-download {
  color: #6e7681;
  font-size: 14px;
  text-align: center;
  padding: 12px 0;
}

.source-link {
  color: #3b82f6;
  text-decoration: none;
  font-size: 15px;
}

.source-link:hover {
  text-decoration: underline;
}

/* 下载列表 */
.download-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.download-item {
  display: flex;
  align-items: center;
  padding: 14px;
  background: rgba(28, 33, 40, 0.7);
  backdrop-filter: blur(10px);
  border-radius: 14px;
  text-decoration: none;
  color: #e6edf3;
  transition: background 0.2s, transform 0.15s;
  border: 1px solid rgba(48, 54, 61, 0.4);
}

.download-item:hover {
  background: rgba(33, 38, 45, 0.85);
  transform: translateX(4px);
}

.download-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: bold;
  color: white;
  margin-right: 14px;
  flex-shrink: 0;
}

.download-info {
  flex: 1;
  min-width: 0;
}

.download-name {
  display: block;
  font-size: 15px;
  font-weight: 500;
  margin-bottom: 4px;
}

.download-url {
  display: block;
  font-size: 12px;
  color: #6e7681;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 下载按钮（替换原来的箭头） */
.download-btn {
  font-size: 13px;
  font-weight: 600;
  padding: 8px 18px;
  border-radius: 10px;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  white-space: nowrap;
  flex-shrink: 0;
  transition: opacity 0.2s, transform 0.15s;
}

.download-btn:hover {
  opacity: 0.9;
  transform: scale(1.05);
}

/* 加载 */
.loading {
  text-align: center;
  padding: 120px 20px;
  color: #8b949e;
}

.spinner {
  width: 44px;
  height: 44px;
  border: 3px solid rgba(33, 38, 45, 0.8);
  border-top-color: #3b82f6;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 20px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
