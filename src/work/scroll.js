// Where the reader is in the condensed portfolio, as plain numbers that the
// 3D reads every frame (no React state, so scrolling never re-renders).
//
//   enter  0–1: how far the section has risen over the opening (1 = its top
//          reached the top of the screen)
//   c      chapter cursor: chapter k of CHAPTERS spans c = k … k + 1, so
//          c = 1.5 is halfway through Peel's stretch of the page
//   live   the page is on screen (the boarding pass hasn't been used)

import { CHAPTERS } from './projects.js'

export const scroll = { enter: 0, c: 0, live: true }

export const chapterIndex = (id) => CHAPTERS.indexOf(id)

// Local progress of a chapter: 0 as it starts, 1 as it ends, clamped
export const local = (c, id) => Math.min(1, Math.max(0, c - chapterIndex(id)))

export const clamp01 = (x) => Math.min(1, Math.max(0, x))
// 0 below a, 1 above b, smooth between
export const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// Eases for scrubbed motion
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOut = (t) => 1 - (1 - t) ** 3

// Measured from the chapters' own boxes, so the copy's layout decides the pace
export function measure(scroller, section, chapters) {
  const vh = scroller.clientHeight
  const top = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  scroll.enter = clamp01(1 - top / vh)
  const mid = vh * 0.5
  let c = 0
  for (let k = 0; k < chapters.length; k++) {
    const r = chapters[k].getBoundingClientRect()
    if (r.top <= mid) c = k + clamp01((mid - r.top) / r.height)
  }
  scroll.c = c
  return scroll
}

// The smoothed cursor (src/work/Stage.jsx eases scroll.c into scroll.cs each
// frame): what the 3D follows, so a jump of the scrollbar still glides
export const cursor = () => scroll.cs ?? scroll.c
