import { gsap } from 'gsap'

/**
 * FLIP 变形：让 toEl 从 fromEl 的矩形位置/尺寸变形到自身 CSS 最终位置，
 * 视觉上即「fromEl 变成了 toEl」。toEl 需已渲染且停靠在自然位置（尺寸可测）。
 */
export function morphGrow(fromEl: HTMLElement, toEl: HTMLElement, duration = 0.32) {
  const a = fromEl.getBoundingClientRect()
  const b = toEl.getBoundingClientRect()
  if (!b.width || !b.height) return

  gsap.fromTo(
    toEl,
    {
      x: a.left + a.width / 2 - (b.left + b.width / 2),
      y: a.top + a.height / 2 - (b.top + b.height / 2),
      scaleX: a.width / b.width,
      scaleY: a.height / b.height,
      opacity: 0.55,
      transformOrigin: 'center',
    },
    {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      duration,
      ease: 'power3.out',
      clearProps: 'transform',
    },
  )
}

/** 反向变形：fromEl 收缩回 target 的矩形，动画结束后回调 */
export function morphShrink(
  fromEl: HTMLElement,
  target: HTMLElement,
  duration = 0.26,
  onDone?: () => void,
) {
  const a = fromEl.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  if (!a.width || !a.height) {
    onDone?.()
    return
  }

  gsap.to(fromEl, {
    x: b.left + b.width / 2 - (a.left + a.width / 2),
    y: b.top + b.height / 2 - (a.top + a.height / 2),
    scaleX: b.width / a.width,
    scaleY: b.height / a.height,
    opacity: 0.4,
    duration,
    ease: 'power3.in',
    onComplete: () => {
      gsap.set(fromEl, { clearProps: 'all' })
      onDone?.()
    },
  })
}
