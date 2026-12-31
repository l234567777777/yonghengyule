/**
 * 统一动画工具（基于 GSAP + Flip 插件）
 *
 * FLIP 思路：先记录元素的旧几何状态（First），改动 DOM 后不再让浏览器直接跳变，
 * 而是用 transform 把元素「倒回」旧位置再补间到新位置（Invert / Play），
 * 因此所有位移都发生在 GPU 合成层，不触发布局重排，观感顺滑不卡顿。
 */
import gsap from 'gsap'
import { Flip } from 'gsap/Flip'

gsap.registerPlugin(Flip)

// 系统开启「减少动态效果」时一律不播动画，直接跳到终态
function prefersReduced() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ==================== 1. 标签栏滑动胶囊指示器 ==================== */

/**
 * 把滑动指示器平滑移动到目标标签上
 * @param {HTMLElement} indicator 绝对定位的指示器元素（容器需 position: relative）
 * @param {HTMLElement} target    目标标签按钮
 * @param {object} opts           { animate } 首次落位传 false，避免从左上角飞过来
 *
 * 时长和缓动刻意调得比"流畅"更"有感"：power4.out 是前 30% 时间跑完 80% 路程再缓缓收尾，
 * 胶囊会明显"窜"过去而不是飘过去；0.55s 也长到足以让人看清它在移动。
 */
export function slideIndicator(indicator, target, { animate = true, duration = 0.55, ease = 'power4.out' } = {}) {
  if (!indicator) return

  // 目标不存在或还没渲染出尺寸（display:none / 换行未完成）→ 先藏起来
  if (!target || !target.offsetWidth) {
    gsap.set(indicator, { opacity: 0 })
    return
  }

  // 连续快速切换时先停掉上一段，避免两段动画互相打架
  if (indicator._flipTl) { indicator._flipTl.kill(); indicator._flipTl = null }

  const state = Flip.getState(indicator)

  gsap.set(indicator, {
    width: target.offsetWidth,
    height: target.offsetHeight,
    x: target.offsetLeft,
    y: target.offsetTop,
    opacity: 1
  })

  if (!animate || prefersReduced()) return

  indicator._flipTl = Flip.from(state, {
    duration,
    ease,
    onComplete: () => { indicator._flipTl = null }
  })
}

/* ==================== 2. 卡片网格重排 ==================== */

const CARD_SEL = '.shortcut-card'

// 当前正在播放的重排时间轴 / 参与位移的卡片（同一时刻只允许一段）
let gridTl = null
let gridTargets = []

// 清掉 Flip 写进元素的内联 transform，否则会盖住 :hover 的 CSS transform
function clearGridTransforms() {
  const live = gridTargets.filter(el => el.isConnected)
  if (live.length) gsap.set(live, { clearProps: 'transform' })
  gridTargets = []
}

/**
 * 记录网格快照（必须在改动数据之前调用）
 * @param {HTMLElement} host 容器
 * @param {string} sel       参与重排的元素选择器（元素需带 data-flip-key）
 * 除了 Flip 的几何状态，还给每个元素克隆一份，供离场元素做淡出浮层
 */
export function captureGrid(host, sel = CARD_SEL) {
  if (!host) return null
  const items = Array.from(host.querySelectorAll(sel))
  const prev = new Map()

  items.forEach(el => {
    const key = el.dataset.flipKey
    if (!key) return
    prev.set(key, { rect: el.getBoundingClientRect(), node: el.cloneNode(true) })
  })

  return { state: Flip.getState(items), prev, host, sel }
}

/**
 * 播放网格重排动画（数据改动并渲染完成后调用）
 * - 保留的卡片：GSAP Flip 位移到新位置（GPU transform，不触发重排）
 * - 新增的卡片：缩放淡入
 * - 消失的卡片：克隆浮层原位淡出（Vue 已把原节点摘掉，直接动画原节点看不见）
 */
export function playGrid(snap, { duration = 0.55, ease = 'power3.inOut', stagger = { amount: 0.3 } } = {}) {
  if (!snap) return
  const { state, prev, host } = snap
  const sel = snap.sel || CARD_SEL

  // 上一次重排还没播完就再次切换 → 先收尾，避免残留内联 transform
  if (gridTl) { gridTl.kill(); gridTl = null; clearGridTransforms() }
  if (prefersReduced()) return

  // 动画期间关掉卡片自身的 CSS transition（含 transform），
  // 否则浏览器会把 GSAP 每帧写入的 transform 再补间一次，产生拖尾/抖动
  host.classList.add('flip-animating')
  gsap.delayedCall(duration + 0.8, () => host.classList.remove('flip-animating'))

  try {
    gridTl = Flip.from(state, {
      duration,
      ease,
      stagger,
      onComplete: () => { clearGridTransforms(); gridTl = null }
    })
    gridTargets = state.targets.slice()
  } catch (e) {
    // 极端情况下 Flip 测量失败也不阻断渲染（Vue 已经把新内容画出来了）
    console.warn('网格 Flip 动画跳过：', e)
    gridTl = null
    gridTargets = []
  }

  const now = Array.from(host.querySelectorAll(sel))
  const nowKeys = new Set(now.map(el => el.dataset.flipKey))

  // 新增的卡片：从下方浮起 + 放大淡入
  const entering = now.filter(el => !prev.has(el.dataset.flipKey))
  if (entering.length) {
    gsap.fromTo(
      entering,
      { opacity: 0, y: 34, scale: 0.88 },
      {
        opacity: 1, y: 0, scale: 1,
        duration: 0.5,
        ease: 'power3.out',
        stagger: { amount: 0.4 },
        delay: 0.08,
        clearProps: 'transform,opacity'
      }
    )
  }

  // 消失的卡片：克隆浮层原位淡出
  const layer = document.createElement('div')
  let used = false

  prev.forEach((g, key) => {
    if (nowKeys.has(key)) return
    used = true
    const wrap = document.createElement('div')
    const r = g.rect
    Object.assign(wrap.style, {
      position: 'fixed',
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
      pointerEvents: 'none',
      zIndex: '5',
      willChange: 'opacity, transform'
    })
    Object.assign(g.node.style, { width: '100%', height: '100%', margin: '0', boxSizing: 'border-box' })
    wrap.appendChild(g.node)
    layer.appendChild(wrap)
  })

  if (!used) return

  document.body.appendChild(layer)
  gsap.to(Array.from(layer.children), {
    opacity: 0,
    y: -22,
    scale: 0.93,
    duration: 0.35,
    ease: 'power2.in',
    stagger: { amount: 0.18 },
    onComplete: () => layer.remove()
  })
}

/* ==================== 3. 首屏卡片入场 ==================== */

/**
 * 卡片逐个淡入上浮（只在列表首次渲染 / 换页换数据时调用）
 * 替代原先挂在网格容器上的 CSS 动画：容器不再靠 :key 重建，卡片是自己进场
 * @param {HTMLElement} host 列表容器
 * @param {object} opts      { stagger, sel } sel 是列表项选择器（如 '.resource-card'）
 */
export function enterGrid(host, { stagger = { amount: 0.6 }, sel = CARD_SEL } = {}) {
  if (!host || prefersReduced()) return
  const cards = Array.from(host.querySelectorAll(sel))
  if (!cards.length) return

  // stagger 允许传数字（每项固定延迟）或对象（amount = 总体错峰总时长，更好控总时长）
  const DURATION = 0.55
  const each = typeof stagger === 'number'
    ? stagger
    : (stagger.amount || 0) / Math.max(1, cards.length - 1)

  // 复用与 FLIP 重排同一套「动画期间关闭自身 transition」的开关，
  // 否则 translateY 会被卡片自己的 transition 再补间一次，开场就发糊。
  // 用定时器而不是 onComplete 收尾：连续触发时 onComplete 会互相踩，
  // 定时器每次都重置，保证 class 一定被摘掉（否则 hover 会永久失效）。
  host.classList.add('flip-animating')
  clearTimeout(host._enterTimer)
  host._enterTimer = setTimeout(
    () => host.classList.remove('flip-animating'),
    (DURATION + each * cards.length + 0.3) * 1000
  )

  gsap.fromTo(
    cards,
    { opacity: 0, y: 40, scale: 0.94 },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: DURATION,
      ease: 'power3.out',
      stagger,
      clearProps: 'transform,opacity'
    }
  )
}
