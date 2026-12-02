// Cinematic AI-film block shared by every demo.
//
// Markup (inside the page flow):
//   <section class="film" data-film="/demos-assets/<slug>/film">
//     <div class="film-copy"><p class="film-kicker">…</p><h2>…</h2></div>
//   </section>
// Expects <base>-16x9.mp4, <base>-9x16.mp4 and <base>-poster.jpg.
//
// mountFilm() pins the section, reveals the video with a clip-path + scale on scroll,
// and reports when the film fully covers the viewport (so the page can pause WebGL).
// In ?autoplay=1 (promo recording) videos are driven by the page clock, frame-accurately.

const RECORDING = new URLSearchParams(location.search).has('autoplay')
const films = []

export function mountFilm(section, { gsap, ScrollTrigger, onCover = () => {} }) {
  const base = section.dataset.film
  const portrait = window.matchMedia('(orientation: portrait)').matches
  const video = document.createElement('video')
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'metadata' })
  video.setAttribute('aria-hidden', 'true')
  video.poster = `${base}-poster.jpg`
  video.src = `${base}-${portrait ? '9x16' : '16x9'}.mp4`
  video.className = 'film-video'
  section.prepend(video)
  films.push(video)

  const copy = section.querySelector('.film-copy')
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: '+=140%',
      pin: true,
      scrub: true,
      onToggle: (self) => {
        if (RECORDING) return
        if (self.isActive) video.play().catch(() => {})
        else video.pause()
      },
      onUpdate: (self) => onCover(self.progress > 0.18 && self.progress < 0.95),
    },
  })
  tl.fromTo(video, { clipPath: 'inset(22% 18% 22% 18% round 28px)', scale: 1.18 }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', scale: 1, ease: 'none', duration: 0.45 })
  if (copy) tl.fromTo(copy, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.25 }, 0.3)
  tl.to({}, { duration: 0.3 })
  return { video, timeline: tl, refresh: () => ScrollTrigger.refresh() }
}

// Promo recorder (scripts/record.mjs) advances a virtual clock and awaits window.__onFrame.
// Videos don't follow that clock, so seek them to page time each frame.
if (RECORDING) {
  const prev = window.__onFrame
  const t0 = performance.now()
  window.__onFrame = async (t) => {
    if (prev) await prev(t)
    const now = (performance.now() - t0) / 1000
    await Promise.all(
      films.map(
        (v) =>
          new Promise((r) => {
            if (!v.duration) return r()
            v.pause()
            const target = now % (v.duration - 0.05)
            if (Math.abs(v.currentTime - target) < 0.001) return r()
            v.addEventListener('seeked', r, { once: true })
            v.currentTime = target
          }),
      ),
    )
  }
}

// Minimal styles; each demo restyles .film-copy to match its art direction.
const css = document.createElement('style')
css.textContent = `
.film { position: relative; height: 100vh; overflow: hidden; background: #000; }
.film-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; will-change: clip-path, transform; }
.film::after { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, #0008, transparent 30%, transparent 60%, #000a); }
.film-copy { position: absolute; left: 6vw; right: 6vw; bottom: 10vh; z-index: 1; color: #fff; max-width: 46rem; }
.film-kicker { letter-spacing: .25em; text-transform: uppercase; font-size: .78rem; opacity: .85; margin-bottom: .6rem; }
@media (prefers-reduced-motion: reduce) { .film-video { clip-path: none !important; transform: none !important; } }
`
document.head.appendChild(css)
