import gsap from 'gsap'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import './style.css'

// ?clip=/promo/clips/x.mp4&kicker=..&title=..&badge=..&caps=a|b|c&cta=..&sub=..
const q = new URLSearchParams(location.search)
const $ = (id) => document.getElementById(id)
const HOOK = q.has('hookbg') ? 4.2 : 2.8 // longer hook when an AI cinematic plays behind it
const OUTRO = 3.6

$('kicker').textContent = q.get('kicker') ?? ''
$('title').innerHTML = (q.get('title') ?? '').replace(/\*(.+?)\*/g, '<em>$1</em>')
$('badgeText').textContent = q.get('badge') ?? ''
$('ctaTitle').innerHTML = (q.get('cta') ?? 'Votre site web 3D immersif').replace(/\*(.+?)\*/g, '<em>$1</em>')
$('ctaSub').textContent = q.get('sub') ?? 'Conception · 3D · animation · mise en ligne'
const caps = (q.get('caps') ?? '').split('|').filter(Boolean)
caps.forEach((c) => {
  const el = document.createElement('div')
  el.className = 'cap'
  el.innerHTML = `<span>›</span>${c}`
  $('caps').appendChild(el)
})

const clip = $('clip')
const bg = $('bg')
clip.src = q.get('clip')
// Optional AI-generated cinematic background for the hook (sharp, not blurred).
bg.src = q.get('hookbg') ?? q.get('clip')
if (q.has('hookbg')) bg.classList.add('ai')

clip.addEventListener('loadedmetadata', () => {
  const dur = clip.duration
  window.__tourDuration = HOOK + dur + OUTRO
  window.__ready = true
})

// Recording (?record): videos don't follow the recorder's virtual clock, so seek them every frame.
const REC = q.has('record')
const seek = (v, t) =>
  new Promise((r) => {
    const target = Math.max(0, Math.min(v.duration - 0.05, t))
    if (Math.abs(v.currentTime - target) < 0.001) return r()
    v.addEventListener('seeked', r, { once: true })
    v.currentTime = target
  })
let t0 = null
if (REC) {
  clip.play = bg.play = () => Promise.resolve()
  window.__onFrame = async (now) => {
    if (t0 === null) return
    const t = now - t0
    await Promise.all([seek(clip, t - HOOK + 0.2), seek(bg, q.has('hookbg') ? t : 1.5 + t * 0.5)])
  }
}

window.__startTour = () => {
  t0 = performance.now() / 1000
  const dur = clip.duration
  const tl = gsap.timeline()
  bg.currentTime = 1.5
  // Hook: logo traces itself, then the headline slams in over a blurred preview.
  tl.set('#hook', { autoAlpha: 1 })
    .fromTo('#logo path, #logo circle', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, stagger: 0.1, ease: 'power2.inOut' })
    .from('#kicker', { y: 30, autoAlpha: 0, duration: 0.45, ease: 'power3.out' }, 0.5)
    .from('#title', { y: 60, autoAlpha: 0, skewY: 6, duration: 0.6, ease: 'power4.out' }, 0.7)
    .to('#hook', { autoAlpha: 0, scale: 1.08, duration: 0.35, ease: 'power2.in' }, HOOK - 0.35)
    .call(() => {
      clip.currentTime = 0
      clip.play()
    }, null, HOOK - 0.2)
    .to('#clip', { autoAlpha: 1, duration: 0.3 }, HOOK - 0.25)
    .fromTo('#badge', { x: -40, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out' }, HOOK + 0.2)
  // Feature captions spread across the clip.
  const slot = (dur - 1.5) / Math.max(caps.length, 1)
  document.querySelectorAll('.cap').forEach((el, i) => {
    const t = HOOK + 0.8 + i * slot
    tl.fromTo(el, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: 'back.out(1.6)' }, t)
      .to(el, { y: -20, autoAlpha: 0, duration: 0.3 }, t + slot - 0.35)
  })
  // Outro call to action.
  tl.to('#badge', { autoAlpha: 0, duration: 0.3 }, HOOK + dur - 0.4)
    .to('#shade', { autoAlpha: 0.88, duration: 0.5 }, HOOK + dur - 0.3)
    .set('#cta', { autoAlpha: 1 }, HOOK + dur)
    .from('#cta .logo2', { scale: 0.4, autoAlpha: 0, rotate: -90, duration: 0.6, ease: 'back.out(1.7)' }, HOOK + dur)
    .from('#cta h2, #cta p', { y: 40, autoAlpha: 0, stagger: 0.12, duration: 0.5, ease: 'power3.out' }, HOOK + dur + 0.25)
  bg.play()
}

if (!q.has('record')) clip.addEventListener('loadedmetadata', () => setTimeout(window.__startTour, 300))
