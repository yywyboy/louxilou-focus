import { gsap } from 'gsap'

/**
 * 形变动画期间关闭 backdrop-filter（大面积模糊随缩放逐帧重采样会明显卡顿），
 * 结束后恢复；同时标记 will-change 让浏览器提升合成层。
 */
function prepareMorph(el: HTMLElement): () => void {
  const prevBlur = el.style.backdropFilter
  const prevShadow = el.style.boxShadow
  el.style.backdropFilter = 'none'
  el.style.setProperty('-webkit-backdrop-filter', 'none')
  el.style.boxShadow = 'none'
  el.style.transition = 'none'
  el.style.willChange = 'transform, opacity'
  return () => {
    el.style.backdropFilter = prevBlur
    el.style.removeProperty('-webkit-backdrop-filter')
    el.style.boxShadow = prevShadow
    el.style.transition = ''
    el.style.willChange = ''
  }
}

/**
 * FLIP 变形：让 toEl 从 fromEl 的矩形位置/尺寸变形到自身 CSS 最终位置，
 * 视觉上即「fromEl 变成了 toEl」。
 * 壳层（toEl 本体）负责形变，内容（子元素）延迟淡入，避免文字在缩放中被挤压。
 */
export function morphGrow(fromEl: HTMLElement, toEl: HTMLElement, duration = 0.34) {
  const a = fromEl.getBoundingClientRect()
  const b = toEl.getBoundingClientRect()
  if (!b.width || !b.height) return

  const restore = prepareMorph(toEl)
  const kids = Array.from(toEl.children) as HTMLElement[]
  if (kids.length) gsap.set(kids, { opacity: 0 })

  gsap.fromTo(
    toEl,
    {
      x: a.left + a.width / 2 - (b.left + b.width / 2),
      y: a.top + a.height / 2 - (b.top + b.height / 2),
      scaleX: a.width / b.width,
      scaleY: a.height / b.height,
      opacity: 0.6,
      transformOrigin: 'center',
    },
    {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      duration,
      ease: 'power2.out',
      clearProps: 'transform',
      onComplete: restore,
    },
  )

  if (kids.length) {
    gsap.to(kids, {
      opacity: 1,
      duration: 0.22,
      delay: duration * 0.35,
      ease: 'power2.out',
      overwrite: 'auto',
    })
  }
}

/** 反向变形：fromEl 的内容先隐，壳层收缩回 target 的矩形，结束后回调 */
export function morphShrink(
  fromEl: HTMLElement,
  target: HTMLElement,
  duration = 0.28,
  onDone?: () => void,
) {
  const a = fromEl.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  if (!a.width || !a.height) {
    onDone?.()
    return
  }

  const restore = prepareMorph(fromEl)
  const kids = Array.from(fromEl.children) as HTMLElement[]
  if (kids.length) {
    gsap.to(kids, { opacity: 0, duration: 0.12, ease: 'power1.out', overwrite: 'auto' })
  }

  gsap.to(fromEl, {
    x: b.left + b.width / 2 - (a.left + a.width / 2),
    y: b.top + b.height / 2 - (a.top + a.height / 2),
    scaleX: b.width / a.width,
    scaleY: b.height / a.height,
    opacity: 0.4,
    duration,
    ease: 'power2.in',
    onComplete: () => {
      restore()
      gsap.set(fromEl, { clearProps: 'all' })
      onDone?.()
    },
  })
}
