<template>
  <div class="home">
    <!-- 搜索区域 -->
    <div class="search-section">
      <!-- 搜索引擎切换 -->
      <div class="search-engine-tabs" ref="engineTabsRef">
        <span class="engine-indicator" ref="engineIndicatorRef" aria-hidden="true"></span>
        <button
          v-for="engine in searchEngines"
          :key="engine.id"
          class="engine-tab"
          :class="{ active: currentEngine === engine.id }"
          @click="currentEngine = engine.id"
        >
          {{ engine.name }}
        </button>
      </div>

      <!-- 搜索框 -->
      <div class="search-box">
        <input
          v-model="searchQuery"
          type="text"
          class="search-input"
          :placeholder="searchEngines.find(e => e.id === currentEngine)?.placeholder || '搜索...'"
          @keyup.enter="handleSearch"
        />
        <button class="search-btn" @click="handleSearch" aria-label="搜索">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </button>
      </div>

      <!-- 站内搜索结果 -->
      <div v-if="showLocalResults" class="local-search-results">
        <div class="search-result-header">
          <span class="result-count">找到 {{ localResults.length }} 个结果</span>
          <button class="close-results" @click="closeLocalSearch">✕</button>
        </div>
        <div v-if="localResults.length" class="resource-grid">
          <ResourceCard
            v-for="resource in localResults"
            :key="resource.id"
            :resource="resource"
            @click="goToDetail(resource)"
          />
        </div>
        <div v-else class="empty-state">
          <span class="empty-icon">🔍</span>
          <p>未找到相关资源</p>
        </div>
      </div>
    </div>

    <!-- 分类标签 -->
    <div class="category-section">
      <div class="category-tabs" ref="catTabsRef">
        <span class="cat-indicator" ref="catIndicatorRef" aria-hidden="true"></span>
        <button
          v-for="(cat, idx) in categories"
          :key="cat.id"
          class="cat-tab"
          :class="{ active: currentCategory === cat.id, 'cat-dragging': catDragIndex === idx }"
          :data-flip-key="cat.id"
          draggable="true"
          :title="isLoggedIn() ? '点击切换，拖动可调整顺序' : '点击切换（登录后才能调整顺序）'"
          @click="switchCategory(cat.id)"
          @contextmenu.prevent="onCategoryRightClick($event, cat)"
          @dragstart="onCatDragStart($event, idx)"
          @dragover.prevent="onCatDragOver($event)"
          @drop.prevent="onCatDrop($event, idx)"
          @dragend="onCatDragEnd"
        >
          {{ cat.name }}
        </button>
        <button class="cat-tab add-cat-btn" data-flip-key="__addcat__" @click="tryAddCategory">+</button>
      </div>
    </div>

    <!-- 快捷卡片网格 -->
    <div class="shortcut-section">
      <div class="shortcut-grid" ref="gridRef">
        <div
          v-for="card in paginatedCards"
          :key="card.id"
          class="shortcut-card"
          :class="{ 'dragging': draggedCard?.id === card.id }"
          :data-flip-key="card.id"
          draggable="true"
          @click="openCard(card)"
          @contextmenu.prevent="onCardRightClick($event, card)"
          @dragstart="onDragStart($event, card)"
          @dragover.prevent
          @drop="onDrop($event, card)"
          @dragend="onDragEnd"
        >
          <div class="card-icon">
            <img v-if="card.icon && card.icon.startsWith('http')" :src="card.icon" :alt="card.name" />
            <span v-else>{{ card.icon || '🔗' }}</span>
          </div>
          <div class="card-name">{{ card.name }}</div>
        </div>

        <!-- 添加卡片按钮：作为最后一张卡片，落在当前页时显示 -->
        <div v-if="showAddCardOnCurrentPage" class="shortcut-card add-card" data-flip-key="__add__" @click="tryAddCard">
          <div class="card-icon add-icon">+</div>
          <div class="card-name">添加卡片</div>
        </div>
      </div>

      <!-- 分页：分类卡片数达到每页上限(24)即显示翻页控件 -->
        <div v-if="showPagination" class="pagination">
        <button
          class="page-btn"
          :disabled="currentPage <= 1"
          @click="goPage(currentPage - 1)"
        >‹</button>
        <span class="page-info">{{ currentPage }} / {{ totalPages }}</span>
        <button
          class="page-btn"
          :disabled="currentPage >= totalPages"
          @click="goPage(currentPage + 1)"
        >›</button>
      </div>
    </div>

    <!-- 卡片右键菜单 -->
    <div v-if="cardContextMenu.show" class="context-menu" :style="{ left: cardContextMenu.x + 'px', top: cardContextMenu.y + 'px' }">
      <div class="menu-item" @click="editCard(cardContextMenu.card)">✏️ 编辑</div>
      <div class="menu-item" @click="deleteCard(cardContextMenu.card)">🗑️ 删除</div>
    </div>

    <!-- 分类右键菜单 -->
    <div v-if="catContextMenu.show" class="context-menu" :style="{ left: catContextMenu.x + 'px', top: catContextMenu.y + 'px' }">
      <div class="menu-item" @click="editCategory(catContextMenu.cat)">✏️ 重命名</div>
      <div class="menu-item" @click="deleteCategory(catContextMenu.cat)">🗑️ 删除</div>
    </div>

    <!-- 添加/编辑卡片弹窗 -->
    <div v-if="showAddCard || editingCard" class="modal-overlay" @click.self="closeCardModal">
      <div class="modal">
        <h3>{{ editingCard ? '编辑卡片' : '添加卡片' }}</h3>
        <input v-model="cardForm.name" placeholder="名称" class="modal-input" />
        <input v-model="cardForm.icon" placeholder="图标 (emoji 或 URL)" class="modal-input" />
        <input v-model="cardForm.url" placeholder="链接 URL" class="modal-input" />
        <div class="modal-actions">
          <button class="btn-secondary" @click="closeCardModal">取消</button>
          <button class="btn-primary" @click="saveCard">保存</button>
        </div>
      </div>
    </div>

    <!-- 添加/编辑分类弹窗 -->
    <div v-if="showAddCategory || editingCategory" class="modal-overlay" @click.self="closeCatModal">
      <div class="modal">
        <h3>{{ editingCategory ? '重命名分类' : '添加分类' }}</h3>
        <input v-model="catForm.name" placeholder="分类名称" class="modal-input" />
        <div class="modal-actions">
          <button class="btn-secondary" @click="closeCatModal">取消</button>
          <button class="btn-primary" @click="saveCategory">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onActivated, onUnmounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { api } from '../utils/api'
import { captureGrid, playGrid, slideIndicator, enterGrid } from '../utils/anim'
import ResourceCard from '../components/ResourceCard.vue'

const router = useRouter()
const route = useRoute()

// ===== 登录校验 =====
function isLoggedIn() {
  return !!localStorage.getItem('token')
}

// 修改操作前要求登录，未登录则提示并引导前往登录页
function requireLogin() {
  if (isLoggedIn()) return true
  const go = confirm('修改卡片需要先登录，是否前往登录页面？')
  if (go) router.push('/login?redirect=/')
  return false
}

function tryAddCard() {
  if (!requireLogin()) return
  showAddCard.value = true
}

function tryAddCategory() {
  if (!requireLogin()) return
  showAddCategory.value = true
}

// 搜索引擎
const searchEngines = [
  { id: 'baidu', name: '百度', placeholder: '百度搜索...' },
  { id: 'google', name: 'Google', placeholder: 'Google 搜索...' },
  { id: 'local', name: '站内', placeholder: '站内搜索...' }
]

// 默认搜索引擎：百度（searchEngines 第一项，指示器初始落位在最左）
const currentEngine = ref('baidu')
const searchQuery = ref('')
const showLocalResults = ref(false)
const localResults = ref([])
const isSearching = ref(false)

// 分类和卡片数据
const categories = ref([])
const defaultCategories = ref([]) // 后台配置的默认分类（用于名称同步）
const currentCategory = ref('')
const cards = ref([])
const currentPage = ref(1)
const itemsPerPage = 24 // 6列 x 4排（恢复原始每页数量）

// 拖拽
const draggedCard = ref(null)

// ==================== 标签滑动指示器 + 卡片网格重排（GSAP Flip） ====================
const engineTabsRef = ref(null)
const engineIndicatorRef = ref(null)
const catTabsRef = ref(null)
const catIndicatorRef = ref(null)
const gridRef = ref(null)

// animate=false 用于首次落位/窗口尺寸变化，避免指示器从左上角飞过来
function syncEngineIndicator(animate = true) {
  const wrap = engineTabsRef.value
  if (!wrap) return
  slideIndicator(engineIndicatorRef.value, wrap.querySelector('.engine-tab.active'), { animate })
}

function syncCatIndicator(animate = true) {
  const wrap = catTabsRef.value
  if (!wrap) return
  slideIndicator(catIndicatorRef.value, wrap.querySelector('.cat-tab.active'), { animate })
}

// 响应式：容器尺寸变化（换行、字体加载、窗口缩放）时重新贴合
let tabsRO = null
let tabsRaf = 0
function onTabsResize() {
  cancelAnimationFrame(tabsRaf)
  tabsRaf = requestAnimationFrame(() => {
    syncEngineIndicator(false)
    syncCatIndicator(false)
  })
}

// 右键菜单
const cardContextMenu = ref({ show: false, x: 0, y: 0, card: null })
const catContextMenu = ref({ show: false, x: 0, y: 0, cat: null })

// 弹窗
const showAddCard = ref(false)
const showAddCategory = ref(false)
const editingCard = ref(null)
const editingCategory = ref(null)

const cardForm = ref({ name: '', icon: '', url: '' })
const catForm = ref({ name: '' })

// 计算当前分类的卡片
const currentCards = computed(() => {
  // 如果当前分类是 home（默认），显示所有 home 分类的卡片
  if (currentCategory.value === 'home' || !currentCategory.value) {
    return cards.value.filter(c => !c.category || c.category === 'home' || c.category === 'all')
  }
  return cards.value.filter(c => c.category === currentCategory.value)
})

// 分页后的卡片
const paginatedCards = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage
  return currentCards.value.slice(start, start + itemsPerPage)
})

// 总页数（「+ 添加卡片」快捷卡算作最后一张卡片，故总数 +1）
const totalPages = computed(() => {
  return Math.ceil((currentCards.value.length + 1) / itemsPerPage)
})

// 「+ 添加卡片」卡作为最后一张卡片：其位置索引 = 真实卡片数，
// 仅当它落在区间 [start, start+itemsPerPage) 内时才显示在当前页。
// 例：24 张真实卡片 → 该卡为第 25 个 → 落在第 2 页第 1 位。
const showAddCardOnCurrentPage = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage
  const addIndex = currentCards.value.length
  return addIndex >= start && addIndex < start + itemsPerPage
})

// 是否显示翻页控件：仅当当前分类卡片数达到每页上限(24)时显示，避免空翻页条
const showPagination = computed(() => {
  return currentCards.value.length >= itemsPerPage
})

// 合并「默认卡片」与「用户卡片」。
// ⚠️ 关键：必须按【用户保存的数组顺序】遍历，而不是按默认顺序遍历。
// 旧实现用 defList.forEach 构建 result，导致用户拖拽排序被默认顺序覆盖，
// 刷新后卡片回到原位（拖拽位置存进了库，但读出来时被重排）。
// 规则：
//   1) 位置：遵循用户保存的顺序
//   2) 内容：用户改过的用用户版本，未改的用默认版本（这样后台更新默认卡片能持续同步）
//   3) 后台新增、用户快照里没有的卡片 → 追加到末尾，不会插队打乱用户排序
function mergeUserCards(defaultsMap, userData) {
  const stripCat = (c) => { const { category, ...r } = c; return r }
  const merged = {}
  Object.keys(defaultsMap || {}).forEach(cat => {
    merged[cat] = (defaultsMap[cat] || []).map(c => ({ ...c }))
  })

  Object.keys(userData || {}).forEach(cat => {
    if (cat === '_categories') return
    const val = userData[cat]
    if (!val) return

    // 兼容两种存储格式：
    //   老格式（纯数组）      : [card, card, ...]
    //   新格式（带删除列表）  : { cards: [...], deleted: [id, ...] }
    let userCards = null
    let deletedIds = []
    if (Array.isArray(val)) {
      userCards = val
    } else if (val && Array.isArray(val.cards)) {
      userCards = val.cards
      deletedIds = Array.isArray(val.deleted) ? val.deleted : []
    }
    if (!userCards) return
    const deletedSet = new Set(deletedIds)

    const defList = defaultsMap[cat] || []
    const defById = {}
    defList.forEach(c => { if (c && c.id) defById[c.id] = c })

    const result = []
    const seen = new Set()

    // 1) 按用户保存的顺序排列 —— 保留拖拽排序
    userCards.forEach(uc => {
      if (!uc || !uc.id || seen.has(uc.id)) return
      seen.add(uc.id)
      const dc = defById[uc.id]
      if (!dc) {
        result.push({ ...uc, category: cat })              // 用户新增的卡片
      } else if (JSON.stringify(stripCat(uc)) !== JSON.stringify(stripCat(dc))) {
        result.push({ ...uc, category: cat })              // 用户改过内容 → 用用户版本
      } else {
        result.push({ ...dc, category: cat })              // 内容一致 → 用默认版本（后台更新可同步），位置仍按用户排序
      }
    })

    // 2) 后台新增、用户快照里没有、且用户没删过的卡片 → 追加到末尾（不打乱用户排序）
    defList.forEach(dc => {
      if (dc && dc.id && !seen.has(dc.id) && !deletedSet.has(dc.id)) {
        seen.add(dc.id)
        result.push({ ...dc, category: cat })
      }
    })

    merged[cat] = result
  })

  return merged
}

// 加载数据
async function loadData() {
  // 每次加载先复位：只有本次成功拉到远程默认卡片才允许写库
  defaultsReady = false

  // 加载分类标签 - 从后台默认分类配置读取（名称与后台保持同步）
  // 不使用 API 返回的 software/learning 等分类(那些是分类页用的)
  await loadDefaultCategories()

  // 1. 加载全局默认卡片（只读），作为所有分类的基底
  const defaultsMap = {} // category -> 卡片数组
  try {
    const cardsRes = await api.get('/api/default-cards')
    const cardsData = cardsRes.data || cardsRes
    if (Array.isArray(cardsData)) {
      // 兼容旧版扁平数组格式
      cardsData.forEach(card => {
        if (card && card.id) {
          const cat = card.category || 'home'
          ;(defaultsMap[cat] = defaultsMap[cat] || []).push(card)
        }
      })
    } else if (cardsData && typeof cardsData === 'object') {
      Object.entries(cardsData).forEach(([cat, cardList]) => {
        if (cat === '_categories' || !Array.isArray(cardList)) return
        defaultsMap[cat] = cardList.map(card => ({ ...card, category: cat }))
      })
    }
  } catch (e) {
    console.warn('从远程加载默认卡片失败:', e)
  }

  // ⚠️ 安全兜底：默认卡片接口失败 / 返回空时，必须用本地内置默认数据补齐基底。
  // 否则下面的合并会以「空基底」进行，最终只剩用户云端有数据的分类，
  // 软件/容器等未改动过的分类会整类消失（且会被 saveCards 写回固化）。
  if (Object.keys(defaultsMap).length === 0) {
    console.warn('远程默认卡片为空，回退本地内置默认数据')
    // loadDefaultData 会把当前分类重置为「我的主页」，这里保留用户原所在分类
    const keepCat = currentCategory.value
    loadDefaultData()
    if (keepCat && categories.value.find(c => c.id === keepCat)) {
      currentCategory.value = keepCat
    }
    cards.value.forEach(c => {
      const cat = (c.category || 'home')
      if (c && c.id) (defaultsMap[cat] = defaultsMap[cat] || []).push({ ...c, category: cat })
    })
  } else {
    defaultsReady = true
  }

  // 记录默认卡片快照，供 saveCards 做差异保存
  defaultsSnapshot = {}
  Object.entries(defaultsMap).forEach(([cat, list]) => {
    defaultsSnapshot[cat] = JSON.stringify(list.map(({ category, ...rest }) => rest))
  })

  // 2. 已登录：默认卡片为基底 + 用户覆盖（后台修改默认卡片即时同步；用户自己改/增/删的保留）
  if (localStorage.getItem('token')) {
    try {
      const userRes = await api.get('/api/user/cards')
      const userData = userRes.data || userRes
      if (userData && typeof userData === 'object') {
        // 恢复账户里的自定义分类（存在特殊键 _categories）
        // 用 mergeCategories：保留用户拖拽顺序，未重命名的分类跟随后台默认名称
        if (Array.isArray(userData._categories) && userData._categories.length > 0) {
          categories.value = mergeCategories(defaultCategories.value, userData._categories)
          if (!categories.value.find(c => c.id === currentCategory.value)) {
            currentCategory.value = categories.value[0]?.id || 'home'
          }
        }
        // 以用户保存的顺序为准合并（保留拖拽排序），后台新增的默认卡片追加到末尾
        const merged = mergeUserCards(defaultsMap, userData)
        cards.value = Object.values(merged).flat()
        await saveCards() // 归一化为干净覆盖格式，保证后续后台更新持续同步
        return
      }
    } catch (e) {
      console.warn('加载账户卡片失败（可能登录已过期）:', e)
    }

    // 3. 账户云端无数据：迁移 localStorage 历史遗留数据（与默认合并成完整快照后上传）
    const localCards = localStorage.getItem('user_custom_cards')
    if (localCards) {
      try {
        const parsed = JSON.parse(localCards)
        const userMap = {}
        if (Array.isArray(parsed)) {
          parsed.forEach(card => {
            if (card && card.id) {
              const cat = card.category || 'home'
              ;(userMap[cat] = userMap[cat] || []).push(card)
            }
          })
        } else if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([cat, cardList]) => {
            if (cat === '_categories' || !Array.isArray(cardList)) return
            userMap[cat] = cardList.map(card => ({ ...card, category: cat }))
          })
        }
        if (Object.keys(userMap).length > 0) {
          const merged = { ...defaultsMap }
          Object.entries(userMap).forEach(([cat, list]) => { merged[cat] = list })
          cards.value = Object.values(merged).flat()
          await saveCards() // 完整快照上传到当前账户
          localStorage.removeItem('user_custom_cards') // 迁移完成，清除本地遗留
          return
        }
      } catch (e) {
        console.warn('解析本地自定义卡片失败:', e)
      }
    }
  }

  // 4. 未登录 / 账户无数据：使用全局默认卡片
  if (Object.keys(defaultsMap).length > 0) {
    cards.value = Object.values(defaultsMap).flat()
    return
  }
  // 5. fallback: 本地默认数据
  loadDefaultData()
}

// 后台默认分类拉取失败时的本地兜底（与后端 DC_DEFAULT_CATS 保持一致）
const LOCAL_FALLBACK_CATS = [
  { id: 'home', name: '🏠 主页' },
  { id: 'ai', name: '🤖 AI工具' },
  { id: 'cloud', name: '☁️ 云服务' },
  { id: 'container', name: '🐳 容器运维' },
  { id: 'software', name: '💻 软件工具' },
  { id: 'tools', name: '🔧 在线工具' },
  { id: 'learning', name: '📚 学习资源' },
  { id: 'mail', name: '📧 邮箱域名' }
]

// 加载分类标签：优先用后台配置的默认分类（名称自动同步）
async function loadDefaultCategories() {
  let list = LOCAL_FALLBACK_CATS
  try {
    const res = await api.get('/api/default-categories')
    const data = res.data || res
    if (Array.isArray(data) && data.length) list = data
  } catch (e) {
    console.warn('加载后台默认分类失败，使用本地兜底:', e)
  }
  defaultCategories.value = list.map(c => ({ ...c }))
  if (categories.value.length === 0) {
    categories.value = list.map(c => ({ ...c }))
  }
  if (!currentCategory.value || !categories.value.find(c => c.id === currentCategory.value)) {
    currentCategory.value = 'home'
  }
}

// 合并「后台默认分类」与「用户分类」：
//   1) 顺序：遵循用户保存的顺序（拖拽排序结果）
//   2) 名称：用户显式重命名过（custom=true）才用用户名，否则跟随后台默认 → 实现名称同步
//   3) 后台新增的分类追加到末尾，不打乱用户排序
function mergeCategories(defaultCats, userCats) {
  const defById = {}
  ;(defaultCats || []).forEach(c => { if (c && c.id) defById[c.id] = c })
  const result = []
  const seen = new Set()
  ;(userCats || []).forEach(uc => {
    if (!uc || !uc.id || seen.has(uc.id)) return
    seen.add(uc.id)
    const dc = defById[uc.id]
    if (!dc) {
      result.push({ ...uc })                               // 用户自建的分类
    } else if (uc.custom && uc.name) {
      result.push({ ...dc, name: uc.name, custom: true })  // 用户重命名过 → 保留用户名
    } else {
      result.push({ ...dc })                               // 未重命名 → 跟随后台默认名称
    }
  })
  ;(defaultCats || []).forEach(dc => {
    if (dc && dc.id && !seen.has(dc.id)) { seen.add(dc.id); result.push({ ...dc }) }
  })
  return result
}

// 分类标签拖拽排序（与卡片拖拽一致：登录用户才能调整并保存）
const catDragIndex = ref(-1)

function onCatDragStart(e, idx) {
  if (!isLoggedIn()) {
    e.preventDefault()
    return
  }
  catDragIndex.value = idx
  e.dataTransfer.effectAllowed = 'move'
}

function onCatDragOver(e) {
  if (catDragIndex.value < 0) return
  e.dataTransfer.dropEffect = 'move'
}

function onCatDrop(e, idx) {
  const from = catDragIndex.value
  if (from < 0 || from === idx) return
  // 拖拽排序：先记位置再改数组，播一段 Flip 让标签滑到新位置（而不是瞬移）
  const snap = captureGrid(catTabsRef.value, '.cat-tab')
  const list = categories.value.slice()
  const [moved] = list.splice(from, 1)
  list.splice(idx, 0, moved)
  categories.value = list
  catDragIndex.value = -1
  saveCategories()
  nextTick(() => {
    playGrid(snap)
    syncCatIndicator(true)
  })
}

function onCatDragEnd() {
  catDragIndex.value = -1
}

// 默认数据
function loadDefaultData() {
  // 分类标签不要在这里硬编码：优先复用已同步的后台分类（loadDefaultCategories 拉取的结果），
  // 否则兜底触发时会把标签覆盖成旧的硬编码名称，导致与后台不一致。
  if (categories.value.length === 0) {
    const src = defaultCategories.value.length ? defaultCategories.value : LOCAL_FALLBACK_CATS
    categories.value = src.map(c => ({ ...c }))
  }
  currentCategory.value = 'home'

  // 完整默认卡片数据
  cards.value = [
    // home 分类
    { id: 'h1', category: 'home', icon: '🔔', name: 'Notification', url: 'https://notification.eooce.xx.kg/' },
    { id: 'h2', category: 'home', icon: '📺', name: 'Youtube', url: 'https://www.youtube.com/' },
    { id: 'h3', category: 'home', icon: '📧', name: 'Gmail', url: 'https://mail.google.com/' },
    { id: 'h4', category: 'home', icon: '💻', name: 'GitHub', url: 'https://github.com/' },
    { id: 'h5', category: 'home', icon: '🌐', name: 'ip.sb', url: 'https://ip.ssss.nyc.mn/' },
    { id: 'h6', category: 'home', icon: '☁️', name: 'Cloudflare', url: 'https://dash.cloudflare.com/' },
    { id: 'h7', category: 'home', icon: '🤖', name: '自动访问系统', url: 'https://matte.ct8.pl/' },
    { id: 'h8', category: 'home', icon: '🤗', name: 'Huggingface', url: 'https://huggingface.co/' },
    { id: 'h9', category: 'home', icon: '📡', name: 'ITDOG', url: 'https://www.itdog.cn/tcping' },
    { id: 'h10', category: 'home', icon: '📍', name: 'Ping0', url: 'https://ping0.cc/' },
    { id: 'h11', category: 'home', icon: '🔍', name: '浏览器指纹', url: 'https://www.browserscan.net/zh' },
    { id: 'h12', category: 'home', icon: '📊', name: 'nezha面板', url: 'https://ssss.nyc.mn/' },
    { id: 'h13', category: 'home', icon: '🧪', name: 'Api测试', url: 'https://hoppscotch.io/' },
    { id: 'h14', category: 'home', icon: '🔎', name: '域名检查', url: 'https://who.cx/' },
    { id: 'h15', category: 'home', icon: '💰', name: '域名比价', url: 'https://www.nazhumi.com/' },
    { id: 'h16', category: 'home', icon: '🖥️', name: 'NodeSeek', url: 'https://www.nodeseek.com/' },
    { id: 'h17', category: 'home', icon: '🐧', name: 'Linux do', url: 'https://linux.do/' },
    { id: 'h18', category: 'home', icon: '🎵', name: '在线音乐', url: 'https://music.eooce.com/' },
    { id: 'h19', category: 'home', icon: '📍', name: 'Nodeloc', url: 'https://www.nodeloc.com/' },
    { id: 'h20', category: 'home', icon: '📺', name: 'Moontv', url: 'https://moontv.cfapps.jp10.hana.ondemand.com/' },
    { id: 'h21', category: 'home', icon: '🔄', name: '订阅转换', url: 'https://sublink.eooce.com/' },
    { id: 'h22', category: 'home', icon: '⌨️', name: 'webssh', url: 'https://ssh.eooce.com/' },
    { id: 'h23', category: 'home', icon: '📦', name: '文件快递柜', url: 'https://filebox.nnuu.nyc.mn/' },
    { id: 'h24', category: 'home', icon: '🏠', name: '真实地址生成', url: 'https://address.nnuu.nyc.mn/' },
    // AI工具分类
    { id: 'a1', category: 'ai', icon: '🤖', name: 'ChatGPT', url: 'https://chat.openai.com/' },
    { id: 'a2', category: 'ai', icon: '🧠', name: 'Claude', url: 'https://claude.ai/' },
    { id: 'a3', category: 'ai', icon: '🔮', name: 'Deepseek', url: 'https://www.deepseek.com/' },
    { id: 'a4', category: 'ai', icon: '✨', name: 'Google Gemini', url: 'https://gemini.google.com/' },
    { id: 'a5', category: 'ai', icon: '💬', name: '阿里千问', url: 'https://tongyi.aliyun.com/' },
    { id: 'a6', category: 'ai', icon: '🌙', name: 'Kimi', url: 'https://kimi.moonshot.cn/' },
    { id: 'a7', category: 'ai', icon: '❓', name: '问小白', url: 'https://www.wenxiaobai.com/' },
    { id: 'a8', category: 'ai', icon: '⚡', name: 'Genspark', url: 'https://www.genspark.ai/' },
    { id: 'a9', category: 'ai', icon: '💬', name: 'AkashChat', url: 'https://chat.akash.network/' },
    { id: 'a10', category: 'ai', icon: '🎨', name: 'V0', url: 'https://v0.dev/' },
    { id: 'a11', category: 'ai', icon: '🔗', name: 'Same', url: 'https://same.com/' },
    { id: 'a12', category: 'ai', icon: '🐱', name: '喵爪aiSnap', url: 'https://aisnap.miaozhua.com/' },
    { id: 'a13', category: 'ai', icon: '📚', name: 'Readdy', url: 'https://readdy.ai/' },
    { id: 'a14', category: 'ai', icon: '🚪', name: 'Openrouter', url: 'https://openrouter.ai/' },
    { id: 'a15', category: 'ai', icon: '✋', name: 'Manus', url: 'https://manus.im/' },
    { id: 'a16', category: 'ai', icon: '🔍', name: 'Perplexity', url: 'https://www.perplexity.ai/' },
    { id: 'a17', category: 'ai', icon: '🌪️', name: 'Grok', url: 'https://grok.com/' },
    { id: 'a18', category: 'ai', icon: '👨‍💻', name: 'Copilot', url: 'https://github.com/features/copilot' },
    { id: 'a19', category: 'ai', icon: '🫘', name: '豆包', url: 'https://www.doubao.com/' },
    { id: 'a20', category: 'ai', icon: '💡', name: '文心一言', url: 'https://yiyan.baidu.com/' },
    { id: 'a21', category: 'ai', icon: '🤖', name: 'Jules', url: 'https://jules.ai/' },
    { id: 'a22', category: 'ai', icon: '🧪', name: '硅基流动', url: 'https://siliconflow.cn/' },
    { id: 'a23', category: 'ai', icon: '📝', name: 'Kilo Code', url: 'https://kilocode.com/' },
    { id: 'a24', category: 'ai', icon: '📭', name: 'Cursor', url: 'https://cursor.sh/' },
    // 云服务分类
    { id: 'c1', category: 'cloud', icon: '☁️', name: '阿里云', url: 'https://www.aliyun.com/' },
    { id: 'c2', category: 'cloud', icon: '☁️', name: '腾讯云', url: 'https://cloud.tencent.com/' },
    { id: 'c3', category: 'cloud', icon: '🏛️', name: '甲骨文云', url: 'https://www.oracle.com/cloud/' },
    { id: 'c4', category: 'cloud', icon: '🌐', name: '亚马逊云', url: 'https://aws.amazon.com/' },
    { id: 'c5', category: 'cloud', icon: '🐳', name: 'DigitalOcean', url: 'https://www.digitalocean.com/' },
    { id: 'c6', category: 'cloud', icon: '💻', name: 'Vultr', url: 'https://www.vultr.com/' },
    { id: 'c7', category: 'cloud', icon: '🔷', name: '谷歌云', url: 'https://cloud.google.com/' },
    { id: 'c8', category: 'cloud', icon: '🟦', name: 'Azure', url: 'https://azure.microsoft.com/' },
    { id: 'c9', category: 'cloud', icon: '🐧', name: 'Linode', url: 'https://www.linode.com/' },
    { id: 'c10', category: 'cloud', icon: '☁️', name: 'Cloudcone', url: 'https://cloudcone.com/' },
    { id: 'c11', category: 'cloud', icon: '🎯', name: 'Dartnode', url: 'https://dartnode.com/' },
    { id: 'c12', category: 'cloud', icon: '🌏', name: 'DMIT', url: 'https://www.dmit.io/' },
    { id: 'c13', category: 'cloud', icon: '🚂', name: 'Bandwagonhost', url: 'https://bandwagonhost.com/' },
    // 容器分类
    { id: 'd1', category: 'container', icon: '🐳', name: 'Docker Hub', url: 'https://hub.docker.com/' },
    { id: 'd2', category: 'container', icon: '📦', name: 'Portainer', url: 'https://www.portainer.io/' },
    { id: 'd3', category: 'container', icon: '🌐', name: 'Kubernetes', url: 'https://kubernetes.io/' },
    { id: 'd4', category: 'container', icon: '⭐', name: 'Rancher', url: 'https://rancher.com/' },
    { id: 'd5', category: 'container', icon: '☁️', name: 'Helm', url: 'https://helm.sh/' },
    { id: 'd6', category: 'container', icon: '🔄', name: 'Traefik', url: 'https://traefik.io/' },
    { id: 'd7', category: 'container', icon: '🔒', name: 'HashiCorp', url: 'https://www.hashicorp.com/' },
    { id: 'd8', category: 'container', icon: '📝', name: 'Nginx', url: 'https://nginx.org/' },
    { id: 'd9', category: 'container', icon: '📊', name: 'Grafana', url: 'https://grafana.com/' },
    { id: 'd10', category: 'container', icon: '🔥', name: 'Prometheus', url: 'https://prometheus.io/' },
    { id: 'd11', category: 'container', icon: '🎯', name: 'Istio', url: 'https://istio.io/' },
    { id: 'd12', category: 'container', icon: '🌐', name: 'Caddy', url: 'https://caddyserver.com/' },
    // 软件分类
    { id: 's1', category: 'software', icon: '💻', name: 'VS Code', url: 'https://code.visualstudio.com/' },
    { id: 's2', category: 'software', icon: '📝', name: 'Notion', url: 'https://www.notion.so/' },
    { id: 's3', category: 'software', icon: '📦', name: 'Everything', url: 'https://www.voidtools.com/' },
    { id: 's4', category: 'software', icon: '🎵', name: 'Spotify', url: 'https://open.spotify.com/' },
    { id: 's5', category: 'software', icon: '🖼', name: 'OBS Studio', url: 'https://obsproject.com/' },
    { id: 's6', category: 'software', icon: '🎬', name: 'Shotcut', url: 'https://shotcut.org/' },
    { id: 's7', category: 'software', icon: '🎨', name: 'Figma', url: 'https://www.figma.com/' },
    { id: 's8', category: 'software', icon: '📱', name: 'Telegram', url: 'https://telegram.org/' },
    { id: 's9', category: 'software', icon: '💬', name: 'Discord', url: 'https://discord.com/' },
    { id: 's10', category: 'software', icon: '🔐', name: '1Password', url: 'https://1password.com/' },
    { id: 's11', category: 'software', icon: '📊', name: 'TablePlus', url: 'https://tableplus.com/' },
    { id: 's12', category: 'software', icon: '🔧', name: 'Postman', url: 'https://www.postman.com/' },
    // 工具分类
    { id: 't1', category: 'tools', icon: '🎨', name: 'Remove.bg', url: 'https://www.remove.bg/' },
    { id: 't2', category: 'tools', icon: '📐', name: 'TinyPNG', url: 'https://tinypng.com/' },
    { id: 't3', category: 'tools', icon: '🎨', name: 'Coolors', url: 'https://coolors.co/' },
    { id: 't4', category: 'tools', icon: '📊', name: 'Excalidraw', url: 'https://excalidraw.com/' },
    { id: 't5', category: 'tools', icon: '📝', name: 'Carbon', url: 'https://carbon.now.sh/' },
    { id: 't6', category: 'tools', icon: '🎨', name: 'Unsplash', url: 'https://unsplash.com/' },
    { id: 't7', category: 'tools', icon: '🔤', name: 'Google Fonts', url: 'https://fonts.google.com/' },
    { id: 't8', category: 'tools', icon: '🎨', name: 'Iconfont', url: 'https://www.iconfont.cn/' },
    { id: 't9', category: 'tools', icon: '📱', name: 'Canva', url: 'https://www.canva.com/' },
    { id: 't10', category: 'tools', icon: '🎨', name: 'Dribbble', url: 'https://dribbble.com/' },
    { id: 't11', category: 'tools', icon: '📝', name: 'Notion', url: 'https://www.notion.so/' },
    { id: 't12', category: 'tools', icon: '🔧', name: 'Regex101', url: 'https://regex101.com/' },
    // 学习分类
    { id: 'l1', category: 'learning', icon: '📚', name: 'Coursera', url: 'https://www.coursera.org/' },
    { id: 'l2', category: 'learning', icon: '🎓', name: 'edX', url: 'https://www.edx.org/' },
    { id: 'l3', category: 'learning', icon: '💻', name: 'freeCodeCamp', url: 'https://www.freecodecamp.org/' },
    { id: 'l4', category: 'learning', icon: '📖', name: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
    { id: 'l5', category: 'learning', icon: '🎨', name: 'W3Schools', url: 'https://www.w3schools.com/' },
    { id: 'l6', category: 'learning', icon: '🔧', name: 'Stack Overflow', url: 'https://stackoverflow.com/' },
    { id: 'l7', category: 'learning', icon: '📚', name: 'GitHub Docs', url: 'https://docs.github.com/' },
    { id: 'l8', category: 'learning', icon: '🎓', name: 'Udemy', url: 'https://www.udemy.com/' },
    { id: 'l9', category: 'learning', icon: '💻', name: 'Codecademy', url: 'https://www.codecademy.com/' },
    { id: 'l10', category: 'learning', icon: '📖', name: 'Khan Academy', url: 'https://www.khanacademy.org/' },
    { id: 'l11', category: 'learning', icon: '🎨', name: 'Dribbble', url: 'https://dribbble.com/' },
    { id: 'l12', category: 'learning', icon: '📚', name: 'Behance', url: 'https://www.behance.net/' },
    // 邮件与域名分类
    { id: 'm1', category: 'mail', icon: '📧', name: 'Gmail', url: 'https://mail.google.com/' },
    { id: 'm2', category: 'mail', icon: '📧', name: 'Outlook', url: 'https://outlook.live.com/' },
    { id: 'm3', category: 'mail', icon: '📧', name: 'ProtonMail', url: 'https://proton.me/mail' },
    { id: 'm4', category: 'mail', icon: '📧', name: 'Yahoo Mail', url: 'https://mail.yahoo.com/' },
    { id: 'm5', category: 'mail', icon: '📧', name: 'QQ邮箱', url: 'https://mail.qq.com/' },
    { id: 'm6', category: 'mail', icon: '📧', name: '163邮箱', url: 'https://mail.163.com/' },
    { id: 'm7', category: 'mail', icon: '🌐', name: 'Namecheap', url: 'https://www.namecheap.com/' },
    { id: 'm8', category: 'mail', icon: '🌐', name: 'GoDaddy', url: 'https://www.godaddy.com/' },
    { id: 'm9', category: 'mail', icon: '🌐', name: 'Cloudflare', url: 'https://dash.cloudflare.com/' },
    { id: 'm10', category: 'mail', icon: '🌐', name: 'Namesilo', url: 'https://www.namesilo.com/' },
    { id: 'm11', category: 'mail', icon: '🔍', name: 'WHOIS', url: 'https://whois.domaintools.com/' },
    { id: 'm12', category: 'mail', icon: '🔧', name: 'MXToolbox', url: 'https://mxtoolbox.com/' }
  ]
}

// 切换分类
// 用 Flip：切换前记录每张卡片位置，切换后共有的卡片平滑滑到新位置，
// 新增卡片缩放淡入，消失卡片由克隆浮层原位淡出
function switchCategory(catId) {
  if (catId === currentCategory.value) {
    currentPage.value = 1
    return
  }
  const snap = captureGrid(gridRef.value)
  currentCategory.value = catId
  currentPage.value = 1
  nextTick(() => {
    syncCatIndicator(true)
    playGrid(snap)
  })
}

// 翻页（同样走 Flip，进出场更连贯）
function goPage(n) {
  if (n < 1 || n > totalPages.value || n === currentPage.value) return
  const snap = captureGrid(gridRef.value)
  currentPage.value = n
  nextTick(() => playGrid(snap))
}

// 卡片右键菜单
function onCardRightClick(e, card) {
  cardContextMenu.value = { show: true, x: e.clientX, y: e.clientY, card }
}

// 分类右键菜单
function onCategoryRightClick(e, cat) {
  catContextMenu.value = { show: true, x: e.clientX, y: e.clientY, cat }
}

// 关闭菜单
function closeMenus() {
  cardContextMenu.value.show = false
  catContextMenu.value.show = false
}

// 编辑卡片
function editCard(card) {
  if (!requireLogin()) return
  editingCard.value = card
  cardForm.value = { ...card }
  closeMenus()
}

// 删除卡片
async function deleteCard(card) {
  if (!requireLogin()) return
  if (!confirm(`确定删除 "${card.name}" 吗?`)) return
  cards.value = cards.value.filter(c => c.id !== card.id)
  await saveCards()
  closeMenus()
}

// 保存卡片
async function saveCard() {
  if (!requireLogin()) return
  if (!cardForm.value.name || !cardForm.value.url) {
    alert('请填写名称和链接')
    return
  }
  // 存之前补全协议，避免裸域名以后被当相对路径
  cardForm.value.url = normalizeUrl(cardForm.value.url)

  if (editingCard.value) {
    const idx = cards.value.findIndex(c => c.id === editingCard.value.id)
    if (idx > -1) {
      cards.value[idx] = { ...editingCard.value, ...cardForm.value }
    }
  } else {
    const newCard = {
      id: 'c_' + Date.now(),
      category: currentCategory.value,
      ...cardForm.value
    }
    cards.value.push(newCard)
  }

  await saveCards()
  closeCardModal()
}

// 关闭卡片弹窗
function closeCardModal() {
  showAddCard.value = false
  editingCard.value = null
  cardForm.value = { name: '', icon: '', url: '' }
}

// 编辑分类
function editCategory(cat) {
  if (!requireLogin()) return
  editingCategory.value = cat
  catForm.value = { name: cat.name }
  closeMenus()
}

// 删除分类
async function deleteCategory(cat) {
  if (!requireLogin()) return
  if (!confirm(`确定删除分类 "${cat.name}" 吗?该分类下的卡片也将被删除。`)) return
  categories.value = categories.value.filter(c => c.id !== cat.id)
  cards.value = cards.value.filter(c => c.category !== cat.id)
  if (currentCategory.value === cat.id) {
    currentCategory.value = categories.value[0]?.id || ''
  }
  await saveCategories()
  await saveCards()
  closeMenus()
}

// 保存分类
async function saveCategory() {
  if (!requireLogin()) return
  if (!catForm.value.name) {
    alert('请填写分类名称')
    return
  }

  if (editingCategory.value) {
    const idx = categories.value.findIndex(c => c.id === editingCategory.value.id)
    if (idx > -1) {
      categories.value[idx].name = catForm.value.name
      categories.value[idx].custom = true // 用户重命名过 → 不再跟随后台默认名称
    }
  } else {
    const newCat = {
      id: 'cat_' + Date.now(),
      name: catForm.value.name,
      custom: true // 用户自建分类
    }
    categories.value.push(newCat)
    currentCategory.value = newCat.id
  }

  await saveCategories()
  closeCatModal()
}

// 关闭分类弹窗
function closeCatModal() {
  showAddCategory.value = false
  editingCategory.value = null
  catForm.value = { name: '' }
}

// 各分类默认卡片的快照（JSON 字符串，用于差异比较：只把用户改过的分类存进账户，
// 未修改的分类不落库，这样后台更新默认卡片后用户依然能看到）
let defaultsSnapshot = {}

// 默认卡片基底是否已就绪（只有远程拉取成功才为 true）。
// 为 false 时禁止 saveCards 写库 —— 否则会把「不完整的卡片列表」当完整快照上传，
// 造成账号里整类卡片被永久清空。
let defaultsReady = false

// 保存卡片：仅登录用户。写入自己账户（/api/user/cards 按用户隔离）。
// 只保存与后台默认有差异的分类（未改动的分类不写，后台更新默认时能同步到用户端）。
// 内置自动重试（网络错误时最多 3 次，间隔 1s/2s/3s）。
async function saveCards(retryCount = 0) {
  if (!isLoggedIn()) return
  // ⚠️ 护栏：默认卡片基底没拉到时绝不写库。
  // 此时 cards 是不完整的，写回去会把账号里整类卡片清空（不可逆）。
  if (!defaultsReady) {
    console.warn('默认卡片基底未就绪，跳过本次保存（防止覆盖云端数据）')
    return
  }
  const MAX_RETRIES = 3
  try {
    const stripCat = (c) => { const { category, ...r } = c; return r }
    const currentByCat = {}
    cards.value.forEach(c => {
      const cat = c.category || 'home'
      ;(currentByCat[cat] = currentByCat[cat] || []).push(stripCat(c))
    })
    const defMapByCat = {}
    Object.entries(defaultsSnapshot).forEach(([cat, str]) => {
      const arr = JSON.parse(str)
      const m = {}
      arr.forEach(c => { m[c.id] = c })
      defMapByCat[cat] = m
    })
    const allCats = new Set([...Object.keys(currentByCat), ...Object.keys(defaultsSnapshot)])
    for (const cat of allCats) {
      const cur = currentByCat[cat] || []
      const defMap = defMapByCat[cat] || {}
      // 后台默认里有、当前却没有的卡片 → 视为用户删除。
      // 必须显式记录，否则下次读取时会被当作「后台新增」重新加回来。
      const deleted = Object.keys(defMap).filter(id => !cur.some(c => c.id === id))
      // 与默认完全一致、且没有删除记录 → 跳过，保持跟随后台默认更新
      if (JSON.stringify(cur) === JSON.stringify(Object.values(defMap)) && deleted.length === 0) continue
      // 存完整卡片数组（顺序即用户拖拽后的顺序）+ 删除列表
      await api.put('/api/user/cards', { category: cat, cards: cur, deleted })
    }
  } catch (e) {
    // TypeError + "Failed to fetch" / "NetworkError" → 网络层问题，可重试
    const isNetworkError = e instanceof TypeError && (
      e.message.includes('Failed to fetch') ||
      e.message.includes('NetworkError') ||
      e.message.includes('Network request failed')
    )
    if (isNetworkError && retryCount < MAX_RETRIES) {
      console.warn(`保存卡片网络失败，第 ${retryCount + 1} 次重试...`)
      await new Promise(r => setTimeout(r, 1000 * (retryCount + 1)))
      return saveCards(retryCount + 1)
    }
    console.error('保存卡片失败:', e)
    if (isNetworkError) {
      alert('保存失败：无法连接服务器（网络不可达）。卡片改动已保留在当前页面，恢复网络后再次点击保存即可同步。')
    } else {
      alert('保存卡片失败: ' + e.message)
    }
  }
}

// 保存分类：仅登录用户，存到自己账户（user_cards 特殊键 _categories），不写全局 /api/categories
async function saveCategories() {
  if (!isLoggedIn()) return
  try {
    // ⚠️ 只存 id / name / custom 三元组，不存整份快照：
    //    custom=true  → 名称是用户改的，不跟随后台
    //    custom=false → 后台改名称时自动同步到用户端
    const payload = categories.value.map(c => ({ id: c.id, name: c.name, custom: !!c.custom }))
    await api.put('/api/user/cards', { category: '_categories', cards: payload })
  } catch (e) {
    console.error('保存分类失败:', e)
  }
}

// 拖拽排序
function onDragStart(e, card) {
  if (!isLoggedIn()) {
    e.preventDefault()
    e.dataTransfer.effectAllowed = 'none'
    alert('拖拽排序需要先登录')
    return
  }
  draggedCard.value = card
  e.dataTransfer.effectAllowed = 'move'
}

function onDrop(e, targetCard) {
  if (!draggedCard.value || draggedCard.value.id === targetCard.id) return

  const fromIdx = cards.value.findIndex(c => c.id === draggedCard.value.id)
  const toIdx = cards.value.findIndex(c => c.id === targetCard.id)

  if (fromIdx > -1 && toIdx > -1) {
    // 拖拽排序：先记位置再改数组，其余卡片用 Flip 平滑让位
    const snap = captureGrid(gridRef.value)
    const [moved] = cards.value.splice(fromIdx, 1)
    cards.value.splice(toIdx, 0, moved)
    nextTick(() => playGrid(snap))
    saveCards()
  }
}

function onDragEnd() {
  draggedCard.value = null
}

// 搜索处理
async function handleSearch() {
  const query = searchQuery.value.trim()
  if (!query) return

  if (currentEngine.value === 'google') {
    window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, '_blank')
  } else if (currentEngine.value === 'baidu') {
    window.open(`https://www.baidu.com/s?wd=${encodeURIComponent(query)}`, '_blank')
  } else if (currentEngine.value === 'bing') {
    window.open(`https://www.bing.com/search?q=${encodeURIComponent(query)}`, '_blank')
  } else if (currentEngine.value === 'github') {
    window.open(`https://github.com/search?q=${encodeURIComponent(query)}`, '_blank')
  } else if (currentEngine.value === 'local') {
    await doLocalSearch(query)
  }
}

async function doLocalSearch(query) {
  isSearching.value = true
  showLocalResults.value = true
  try {
    const data = await api.searchResources(query)
    localResults.value = Array.isArray(data) ? data : (data.data || [])
  } catch (error) {
    console.error('站内搜索失败:', error)
    localResults.value = []
  } finally {
    isSearching.value = false
  }
}

function closeLocalSearch() {
  showLocalResults.value = false
  localResults.value = []
}

function goToDetail(resource) {
  router.push(`/detail/${resource.id}`)
}

// 补全 URL 协议。卡片链接常被存成裸域名（如 www.ziyoufly.com），
// 直接 window.open 会被浏览器当相对路径拼到本站域名后，
// 变成 https://a520.cc.cd/www.ziyoufly.com 这样的错误跳转。
function normalizeUrl(u) {
  const s = String(u || '').trim()
  if (!s) return ''
  if (/^(https?:)?\/\//i.test(s)) return s
  return 'https://' + s
}

function openCard(card) {
  const url = normalizeUrl(card.url)
  if (url) {
    window.open(url, '_blank')
  }
}

// 点击外部关闭菜单
function onClickOutside(e) {
  if (!e.target.closest('.context-menu')) {
    closeMenus()
  }
}

// 卡片名称自适应：CSS 已限制最多两行（line-clamp:2），
// 两行仍放不下时（scrollHeight > clientHeight）逐级缩小字号直至放下或到达最小字号
const CARD_NAME_MIN_FONT = 10 // 最小字号 px
function fitCardNames() {
  document.querySelectorAll('.card-name').forEach(el => {
    el.style.fontSize = '' // 先重置，恢复 CSS 基准字号（桌面 14px / 移动 12px）
    let size = parseFloat(getComputedStyle(el).fontSize)
    let guard = 0 // 防御性上限，避免极端死循环
    while (el.scrollHeight > el.clientHeight + 1 && size > CARD_NAME_MIN_FONT && guard < 16) {
      size = Math.max(CARD_NAME_MIN_FONT, size - 0.5)
      el.style.fontSize = size + 'px'
      guard++
    }
  })
}

// 窗口尺寸变化时防抖重算
let fitTimer = null
function onWindowResize() {
  clearTimeout(fitTimer)
  fitTimer = setTimeout(fitCardNames, 200)
}

// 从 URL 的 ?page=N（翻页时已写入）恢复当前页码；返回详情/刷新都能回到原页
function restorePageFromUrl() {
  const p = Number(route.query.page)
  if (p >= 1) currentPage.value = Math.min(p, Math.max(1, totalPages.value))
}

onMounted(async () => {
  await loadData()
  restorePageFromUrl()
  document.addEventListener('click', onClickOutside)
  window.addEventListener('resize', onWindowResize)
  window.addEventListener('resize', onTabsResize)
  nextTick(fitCardNames)
  // 标签指示器首次落位（无动画）
  nextTick(() => {
    syncEngineIndicator(false)
    syncCatIndicator(false)
  })
  if (typeof ResizeObserver !== 'undefined') {
    tabsRO = new ResizeObserver(onTabsResize)
    nextTick(() => {
      if (engineTabsRef.value) tabsRO.observe(engineTabsRef.value)
      if (catTabsRef.value) tabsRO.observe(catTabsRef.value)
    })
  }
})

// keep-alive 缓存的组件返回时只触发 onActivated（不重跑 onMounted）
// 必须重新拉取用户卡片数据以同步其他设备的改动，并恢复页码
onActivated(async () => {
  // 仅重新拉取用户自定义卡片（默认卡片不太变，跳过减少请求）
  if (isLoggedIn()) {
    try {
      const userRes = await api.get('/api/user/cards')
      const userData = userRes.data || userRes
      if (userData && typeof userData === 'object') {
        // 以服务器保存的顺序为准合并（与 loadData 共用同一套逻辑，保留拖拽排序）
        const localByCat = {}
        cards.value.forEach(c => {
          const cat = c.category || 'home'
          ;(localByCat[cat] = localByCat[cat] || []).push(c)
        })
        const merged = mergeUserCards(localByCat, userData)
        cards.value = Object.values(merged).flat()
      }
    } catch (e) {
      console.warn('后台同步卡片失败（离线或网络不可达）:', e)
    }
  }
  restorePageFromUrl()
  // keep-alive 返回时标签可能已换行/尺寸变化，重新贴合指示器
  nextTick(() => {
    syncEngineIndicator(false)
    syncCatIndicator(false)
  })
})

// 页面从后台恢复（切 app 再回来）时也同步一次卡片
document.addEventListener('visibilitychange', function onVisChange() {
  if (document.visibilityState === 'visible' && isLoggedIn()) {
    api.get('/api/user/cards').then(res => {
      const userData = res.data || res
      if (userData && typeof userData === 'object') {
        const localByCat = {}
        cards.value.forEach(c => { const cat = c.category || 'home'; (localByCat[cat] = localByCat[cat] || []).push(c) })
        // 以服务器保存的顺序为准合并（共用 mergeUserCards，保留拖拽排序）
        const merged = mergeUserCards(localByCat, userData)
        cards.value = Object.values(merged).flat()
      }
    }).catch(() => {})
  }
})

onUnmounted(() => {
  document.removeEventListener('click', onClickOutside)
  window.removeEventListener('resize', onWindowResize)
  window.removeEventListener('resize', onTabsResize)
  cancelAnimationFrame(tabsRaf)
  if (tabsRO) { tabsRO.disconnect(); tabsRO = null }
  clearTimeout(fitTimer)
})

// 卡片数据/翻页/分类切换后重算字号
watch([paginatedCards, currentPage], () => nextTick(fitCardNames))

// 首屏卡片入场动画。
// ⚠️ 不能放在 onMounted 的 nextTick 里：网格在数据到达前只挂着一个「添加卡片」按钮
// （空数据时 showAddCardOnCurrentPage 也为 true），那时 enterGrid 会扑空，
// 数据到达后卡片是直接闪现的——这正是之前首页看不出入场动画的原因。
// 所以改成等 paginatedCards 第一次真正有内容时再播。
let firstEnterPlayed = false
watch(paginatedCards, (list) => {
  if (firstEnterPlayed || !list.length) return
  firstEnterPlayed = true
  nextTick(() => enterGrid(gridRef.value))
})

// 翻页时把当前页码写入 URL（query）：从详情返回或刷新页面后都能回到当前页
watch(currentPage, (p) => {
  const q = { ...route.query }
  if (p > 1) q.page = String(p)
  else delete q.page
  router.replace({ query: q })
})

// 监听分类变化重置页码
watch(currentCategory, () => {
  currentPage.value = 1
})

// 搜索引擎切换 → 指示器滑动到新标签
watch(currentEngine, () => nextTick(() => syncEngineIndicator(true)))

// 分类增删 / 拖拽排序 → 指示器重新贴合（带滑动）
watch(() => categories.value.map(c => c.id).join('|'), () => nextTick(() => syncCatIndicator(true)))
</script>

<style scoped>
.home {
  padding: 40px 20px 20px;
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

/* 搜索区域 */
.search-section {
  margin-bottom: 48px;
}

/* 搜索引擎切换 */
.search-engine-tabs {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
  position: relative;
}

/* 滑动指示器：胶囊背景由它统一绘制，切换时用 GSAP Flip 平移过去 */
.engine-indicator {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 0;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: 50px;
  background: rgba(59, 130, 246, 0.18);
  backdrop-filter: blur(12px);
  will-change: transform, width, height;
}

.engine-tab {
  padding: 6px 18px;
  background: rgba(20, 25, 35, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #ffffff;
  font-size: 14px;
  cursor: pointer;
  border-radius: 50px;
  transition: color 0.2s, background-color 0.2s, border-color 0.2s;
  backdrop-filter: blur(12px);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  position: relative;
  z-index: 1;
}

.engine-tab:hover { color: #e6edf3; }

.engine-tab.active {
  color: #fff;
  background: transparent; /* 背景交给滑动指示器，切换时不再瞬间跳变 */
  border-color: rgba(59, 130, 246, 0.4);
  font-weight: 600;
}

/* 搜索框 */
.search-box {
  display: flex;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  background: rgba(20, 25, 35, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 999px;
  overflow: hidden;
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
}

.search-input {
  flex: 1;
  padding: 14px 22px;
  background: transparent;
  border: none;
  color: #ffffff;
  font-size: 15px;
  outline: none;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}

.search-input::placeholder {
  color: rgba(255, 255, 255, 0.6);
}

.search-btn {
  width: 56px;
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 16px;
  cursor: pointer;
  transition: color 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.search-btn:hover { color: #fff; }

/* 站内搜索结果 */
.local-search-results {
  margin-top: 20px;
  background: rgba(28, 33, 40, 0.8);
  border: 1px solid rgba(48, 54, 61, 0.6);
  border-radius: 16px;
  padding: 16px;
  backdrop-filter: blur(12px);
}

.search-result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(48, 54, 61, 0.6);
}

.result-count {
  color: #8b949e;
  font-size: 14px;
}

.close-results {
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 18px;
  cursor: pointer;
  padding: 4px 8px;
}

.close-results:hover {
  color: #c9d1d9;
}

.resource-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

/* 分类标签 */
.category-section {
  margin-bottom: 28px;
}

.category-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
  position: relative;
}

/* 分类标签滑动指示器（GSAP Flip 平移） */
.cat-indicator {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 0;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: 50px;
  background: rgba(59, 130, 246, 0.25);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  will-change: transform, width, height;
}

.cat-tab {
  padding: 10px 22px;
  background: rgba(20, 25, 35, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 50px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.25s, background-color 0.25s, border-color 0.25s, opacity 0.25s;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  position: relative;
  z-index: 1;
}

.cat-tab:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(59, 130, 246, 0.4);
}

/* 拖拽排序：拖动中半透明，光标提示可拖动 */
.cat-tab {
  cursor: grab;
}

.cat-tab:active {
  cursor: grabbing;
}

.cat-tab.cat-dragging {
  opacity: 0.45;
  border-style: dashed;
}

.cat-tab.active {
  background: transparent; /* 背景交给滑动指示器，切换时不再瞬间跳变 */
  border-color: rgba(59, 130, 246, 0.6);
  color: #fff;
  font-weight: 600;
}

.add-cat-btn {
  background: rgba(59, 130, 246, 0.15);
  border-color: rgba(59, 130, 246, 0.3);
  font-weight: 600;
}

/* 快捷卡片网格 */
.shortcut-section {
  margin-bottom: 20px;
  padding-bottom: 20px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(6, 220px);
  gap: 14px;
  width: 100%;
  max-width: 1390px;
  justify-content: center;
  justify-items: stretch;
  align-content: start; /* 行不拉伸：稀疏页(如翻到第2页只有1张)卡片保持原高，空白留在底部 */
  /* 预留满 4 排(24张/6列)高度，使翻页按钮始终固定在第四排下方，不随当前页卡片数量上移 */
  min-height: 402px; /* 4*90 + 3*14 */
}

/* 首屏卡片入场动画由 GSAP enterGrid() 负责（卡片逐个淡入上浮）。
   下面这条用于重排动画期间临时屏蔽卡片自身的 transition：
   否则浏览器会把 GSAP 逐帧写入的 transform 再补间一次，出现拖尾/抖动 */
.shortcut-grid.flip-animating .shortcut-card {
  transition: none !important;
}

/* 固定卡片宽度 220px，按视口宽度减少列数（保证不溢出、始终 220px） */
/* 各断点同步预留「满页行数」高度，翻页位置恒定：行数 = ceil(24/列数) */
@media (max-width: 1389px) { .shortcut-grid { grid-template-columns: repeat(5, 220px); min-height: 506px; } } /* 5排: 5*90+4*14 */
@media (max-width: 1155px) { .shortcut-grid { grid-template-columns: repeat(4, 220px); min-height: 610px; } } /* 6排: 6*90+5*14 */
@media (max-width: 921px)  { .shortcut-grid { grid-template-columns: repeat(3, 220px); min-height: 818px; } } /* 8排: 8*90+7*14 */
@media (max-width: 687px)  { .shortcut-grid { grid-template-columns: repeat(2, 220px); min-height: 1234px; } } /* 12排: 12*90+11*14 */

.shortcut-card {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  padding: 14px 18px;
  background: rgba(20, 25, 35, 0.05);
  border-radius: 12px;
  cursor: pointer;
  transition: transform 0.3s ease, background-color 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  min-height: 90px;
  min-width: 0;
}

.shortcut-card:hover {
  transform: translateY(-4px);
  background: rgba(30, 35, 50, 0.4);
  border-color: rgba(59, 130, 246, 0.4);
  box-shadow: 0 8px 24px rgba(59, 130, 246, 0.2);
}

.shortcut-card.dragging {
  opacity: 0.5;
}

.add-card {
  background: rgba(59, 130, 246, 0.1);
  border-style: dashed;
  border-color: rgba(59, 130, 246, 0.4);
}

.add-card:hover {
  background: rgba(59, 130, 246, 0.2);
}

.card-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  line-height: 1;
  flex-shrink: 0;
}

.card-icon img {
  width: 32px;
  height: 32px;
  object-fit: contain;
  border-radius: 8px;
}

.add-icon {
  font-size: 24px;
  color: #3b82f6;
  font-weight: 300;
}

.card-name {
  font-size: 14px;
  color: #ffffff;
  text-align: left;
  overflow: hidden;
  font-weight: 600;
  flex: 1;
  min-width: 0;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  line-height: 1.4;
  /* 最多显示两行 */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  /* 永远不在单词内部断行：
     多个单词在空格处自然换行；
     单个单词过长不拆断，由 JS fitCardNames() 自适应缩小字号 */
  word-break: normal;
  overflow-wrap: normal;
}

/* 分页：置于卡片网格正常文档流中，因网格已预留满 4 排高度，翻页条恒定在第四排下方 30px 居中 */
.pagination {
  position: relative;
  margin-top: 30px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  width: 100%;
}

.page-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.1);
  color: #c9d1d9;
  font-size: 18px;
  font-family: monospace;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.page-btn:hover:not(:disabled) {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.4);
}

.page-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.page-info {
  color: #8b949e;
  font-size: 14px;
  min-width: 60px;
  text-align: center;
}

/* 右键菜单 */
.context-menu {
  position: fixed;
  background: rgba(28, 33, 40, 0.95);
  border: 1px solid rgba(48, 54, 61, 0.8);
  border-radius: 12px;
  padding: 8px 0;
  min-width: 140px;
  z-index: 1000;
  backdrop-filter: blur(12px);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}

.menu-item {
  padding: 10px 16px;
  color: #c9d1d9;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s;
}

.menu-item:hover {
  background: rgba(59, 130, 246, 0.2);
}

/* 弹窗 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 20px;
  backdrop-filter: blur(4px);
}

.modal {
  background: rgba(22, 27, 34, 0.95);
  border: 1px solid rgba(48, 54, 61, 0.8);
  border-radius: 20px;
  padding: 28px;
  width: 100%;
  max-width: 400px;
  backdrop-filter: blur(16px);
}

.modal h3 {
  color: #f0f6fc;
  font-size: 18px;
  margin-bottom: 20px;
  text-align: center;
}

.modal-input {
  width: 100%;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  color: #e6edf3;
  font-size: 15px;
  margin-bottom: 12px;
  outline: none;
  transition: border-color 0.2s;
}

.modal-input:focus {
  border-color: #3b82f6;
}

.modal-input::placeholder {
  color: #6e7681;
}

.modal-actions {
  display: flex;
  gap: 12px;
  margin-top: 20px;
}

.modal-actions button {
  flex: 1;
  padding: 12px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: none;
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.08);
  color: #8b949e;
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.12);
}

.btn-primary {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
}

.btn-primary:hover {
  opacity: 0.9;
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 40px;
  color: #6e7681;
}

.empty-icon {
  font-size: 48px;
  display: block;
  margin-bottom: 12px;
}

/* 响应式 */
@media (max-width: 768px) {
  .home {
    padding: 16px;
  }

  .search-box {
    max-width: 100%;
  }

  .shortcut-card {
    padding: 20px 12px;
    min-height: 100px;
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }

  /* 移动端卡片高 100px：2列共12排 = 12*100 + 11*14，翻页位置恒定 */
  .shortcut-grid {
    min-height: 1354px;
  }

  .card-icon {
    width: 40px;
    height: 40px;
    font-size: 28px;
  }

  .card-name {
    font-size: 12px;
  }

  .category-tabs {
    gap: 8px;
  }

  .cat-tab {
    padding: 8px 14px;
    font-size: 13px;
  }

  .resource-grid {
    grid-template-columns: 1fr;
  }
}
</style>

