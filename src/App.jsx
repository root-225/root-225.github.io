import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import profile from './data/profile.json'
import projects from './data/projects.json'
import skills from './data/skills.json'
import timeline from './data/timeline.json'
import demos from './data/demos.json'
import Logo from './components/Logo.jsx'
import Icon from './components/Icon.jsx'
import { rig } from './rig.js'
import Terminal from './components/Terminal.jsx'

// three.js scene is a lazy chunk, loaded after first paint.
const World = lazy(() => import('./components/World.jsx'))
const YEAR = new Date().getFullYear()

const LEVELS = [
  { id: 'perimetre', code: 'B0', name: 'Périmètre' },
  { id: 'identite', code: 'B1', name: 'Pare-feu' },
  { id: 'competences', code: 'B2', name: 'Salle serveurs' },
  { id: 'ia', code: 'B3', name: 'Noyau IA' },
  { id: 'projets', code: 'B4', name: 'Opérations' },
  { id: 'studio', code: 'B5', name: 'Studio 3D' },
  { id: 'journal', code: 'B6', name: 'Journal' },
  { id: 'contact', code: 'B7', name: 'Uplink' },
]
const STATUS = { live: 'EN LIGNE', wip: 'EN COURS', prod: 'PRODUCTION' }
const aiGroup = skills.find((s) => s.id === 'ai')
const rackGroups = skills.filter((s) => s.id !== 'ai')

/* ---------- boot gate ---------- */

const BOOT = [
  'init secure_shell --node abidjan-ci',
  'handshake tls1.3 ........ ok',
  'loading neural core ...... ok',
  'firewall policy ......... strict',
  `identity: ${profile.alias}`,
]

function Gate({ onEnter }) {
  const [p, setP] = useState(0)
  const [lines, setLines] = useState(0)
  const holding = useRef(false)
  const prog = useRef(0)
  const done = useRef(false)

  useEffect(() => {
    const id = setInterval(() => setLines((n) => (n < BOOT.length ? n + 1 : n)), 260)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    let raf
    let prev = performance.now()
    const loop = (now) => {
      const dt = (now - prev) / 1000
      prev = now
      prog.current = Math.max(0, Math.min(1, prog.current + (holding.current ? dt / 0.9 : -dt * 1.5)))
      setP(prog.current)
      if (prog.current >= 1 && !done.current) {
        done.current = true
        onEnter()
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const key = (v) => (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        holding.current = v
      }
    }
    const down = key(true)
    const up = key(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [onEnter])

  const hold = (v) => () => (holding.current = v)
  return (
    <div className="gate" role="dialog" aria-label="Accès au portfolio">
      {/* AI-generated datacenter fly-through (Higgsfield / Seedance) */}
      <video
        className="gate-video"
        src={matchMedia('(orientation: portrait)').matches ? '/media/film-9x16.mp4' : '/media/film-16x9.mp4'}
        poster="/media/film-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
      />
      <Logo draw className="gate-logo" />
      <pre className="gate-log" aria-hidden="true">
        {BOOT.slice(0, lines).map((l) => `> ${l}\n`)}
      </pre>
      <button
        type="button"
        className="gate-btn"
        style={{ '--p': p }}
        onPointerDown={hold(true)}
        onPointerUp={hold(false)}
        onPointerLeave={hold(false)}
        onDoubleClick={onEnter}
      >
        <span className="gate-ring" aria-hidden="true" />
        <span>MAINTENIR POUR ACCÉDER</span>
      </button>
      <p className="gate-hint">clic maintenu · ou touche Espace</p>
      <button type="button" className="gate-skip" onClick={onEnter}>
        passer l’intro →
      </button>
    </div>
  )
}

/* ---------- HUD ---------- */

function Clock() {
  const [t, setT] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return <>{t.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan' })} GMT</>
}

function Hud({ level, depth, onTerminal }) {
  const cur = LEVELS[level]
  const pos = useRef(null)
  useEffect(() => {
    const move = (e) => {
      if (pos.current) pos.current.textContent = `X:${String(Math.round(e.clientX)).padStart(4, '0')} Y:${String(Math.round(e.clientY)).padStart(4, '0')}`
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  return (
    <>
      <header className="hud-top">
        <a href="#perimetre" className="hud-brand" aria-label="Retour en haut">
          <Logo className="size-9" />
          <span>
            <b>{profile.alias}</b>
            <small>{profile.name}</small>
          </span>
        </a>
        <div className="hud-status" aria-live="polite">
          <span className="pulse-dot" />
          <span className="hud-level">
            {cur.code} · {cur.name}
          </span>
          <span className="hud-clock">
            <Clock />
          </span>
        </div>
      </header>
      <nav className="hud-rail" aria-label="Niveaux">
        {LEVELS.map((l, i) => (
          <a key={l.id} href={`#${l.id}`} className={i === level ? 'on' : ''} aria-current={i === level ? 'true' : undefined}>
            <span>{l.code}</span>
            <em>{l.name}</em>
          </a>
        ))}
      </nav>
      <div className="hud-bl" aria-hidden="true">
        <span>LAT 05.36°N · LON 04.01°W</span>
        <span ref={pos}>X:0000 Y:0000</span>
        <span>PROFONDEUR −{depth} m</span>
      </div>
      <button type="button" className="hud-term" onClick={onTerminal} title="Terminal (touche `)">
        &gt;_ terminal
      </button>
    </>
  )
}

function Reticle() {
  const el = useRef(null)
  const [label, setLabel] = useState(null)
  useEffect(() => {
    const move = (e) => {
      if (el.current) el.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    }
    const hover = (e) => setLabel(e.detail)
    window.addEventListener('pointermove', move)
    window.addEventListener('world-hover', hover)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('world-hover', hover)
    }
  }, [])
  return (
    <div ref={el} className={`reticle ${label ? 'on' : ''}`} aria-hidden="true">
      <span className="reticle-ring" />
      {label && <span className="reticle-label">{label}</span>}
    </div>
  )
}

/* ---------- content ---------- */

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')),
      { threshold: 0.15 },
    )
    document.querySelectorAll('.reveal').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [])
}

function Level({ i, side = 'left', title, children, wide }) {
  const l = LEVELS[i]
  return (
    <section id={l.id} className={`level level--${side}`} aria-labelledby={`${l.id}-t`}>
      <div className={`card reveal ${wide ? 'card--wide' : ''}`}>
        <p className="eyebrow">
          <span>{l.code}</span> {l.name}
        </p>
        <h2 id={`${l.id}-t`} className="glitch" data-text={title}>
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

function Socials() {
  return (
    <ul className="socials">
      {profile.socials.map((s) => (
        <li key={s.id}>
          <a href={s.url} target="_blank" rel="noreferrer" aria-label={s.label}>
            <Icon name={s.id} />
          </a>
        </li>
      ))}
    </ul>
  )
}

function Contact() {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    navigator.clipboard?.writeText(profile.email).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  return (
    <Level i={7} side="center" title="Ouvrir un canal sécurisé">
      <p className="lead">Une mission, un audit, une formation ou un projet IA ? Le canal est ouvert.</p>
      <div className="row">
        <a className="btn btn--hot" href={`mailto:${profile.email}`}>
          <Icon name="mail" className="size-4" /> {profile.email}
        </a>
        <button type="button" className="btn" onClick={copy}>
          <Icon name="copy" className="size-4" /> {copied ? 'copié ✓' : 'copier'}
        </button>
        <a className="btn" href={profile.cv.pdf} download>
          <Icon name="download" className="size-4" /> CV (PDF)
        </a>
      </div>
      <Socials />
    </Level>
  )
}

/* ---------- app ---------- */

export default function App() {
  const [entered, setEntered] = useState(false)
  const [level, setLevel] = useState(0)
  const [depth, setDepth] = useState(0)
  const [term, setTerm] = useState(false)
  useReveal()

  const goTo = useCallback((id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), [])

  const enter = useCallback(() => {
    setEntered(true)
    rig.glitch = 1.2
  }, [])

  useEffect(() => {
    document.body.style.overflow = entered ? '' : 'hidden'
  }, [entered])

  // ?autoplay=1 : scripted scroll tour through every level (used to record promo videos).
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('autoplay')) return
    enter()
    document.documentElement.style.scrollBehavior = 'auto'
    document.documentElement.classList.add('autoplay')
    const MOVE = 1.6
    const HOLD = 2.4
    window.__tourDuration = LEVELS.length * (MOVE + HOLD) + 1
    window.__startTour = () => {
      const centers = LEVELS.map((l) => {
        const el = document.getElementById(l.id)
        return Math.min(el.offsetTop + el.offsetHeight / 2 - innerHeight / 2, document.body.scrollHeight - innerHeight)
      })
      const t0 = performance.now()
      const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
      const step = (now) => {
        const t = (now - t0) / 1000
        const i = Math.min(Math.floor(t / (MOVE + HOLD)), LEVELS.length - 1)
        const k = Math.min(1, (t - i * (MOVE + HOLD)) / MOVE)
        const from = i === 0 ? 0 : centers[i - 1]
        scrollTo(0, from + (Math.max(0, centers[i]) - from) * ease(Math.max(0, k)))
        if (t < window.__tourDuration) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }
  }, [enter])

  // Scroll -> fractional level index for the camera rig.
  useEffect(() => {
    let tops = []
    let lastY = window.scrollY
    let lastLevel = 0
    const measure = () => {
      tops = LEVELS.map((l) => {
        const el = document.getElementById(l.id)
        return el.offsetTop + el.offsetHeight / 2 - window.innerHeight / 2
      })
    }
    const onScroll = () => {
      const y = window.scrollY
      let t = 0
      if (y >= tops[tops.length - 1]) t = tops.length - 1
      else if (y > tops[0]) {
        const i = tops.findIndex((v, k) => y >= v && y < tops[k + 1])
        t = i + (y - tops[i]) / (tops[i + 1] - tops[i])
      }
      rig.t = t
      rig.vel = y - lastY
      lastY = y
      const lv = Math.round(t)
      if (lv !== lastLevel) {
        lastLevel = lv
        rig.glitch = Math.max(rig.glitch, 0.6)
        setLevel(lv)
      }
      setDepth(Math.round(t * 60))
    }
    const onMove = (e) => {
      rig.mx = e.clientX / window.innerWidth - 0.5
      rig.my = e.clientY / window.innerHeight - 0.5
    }
    measure()
    onScroll()
    const ro = new ResizeObserver(() => {
      measure()
      onScroll()
    })
    ro.observe(document.body)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onMove)
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  useEffect(() => {
    const k = (e) => {
      if (e.key === '`' || e.key === '²') {
        e.preventDefault()
        setTerm((v) => !v)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  return (
    <>
      <Suspense fallback={<div className="world no-webgl" />}>
        <World projects={projects} demos={demos} onNavigate={goTo} />
      </Suspense>
      <div className="scan" aria-hidden="true" />
      {!entered && <Gate onEnter={enter} />}
      <Hud level={level} depth={depth} onTerminal={() => setTerm(true)} />
      {term && <Terminal onClose={() => setTerm(false)} />}
      <Reticle />

      <main className={entered ? 'on' : ''}>
        <section id="perimetre" className="level level--left hero" aria-labelledby="hero-t">
          <div className="reveal in">
            <p className="eyebrow">
              <span>B0</span> Périmètre · connexion établie
            </p>
            <h1 id="hero-t" className="glitch" data-text={profile.firstNames}>
              {profile.firstNames}
              <br />
              <strong>{profile.lastName}</strong>
            </h1>
            <p className="alias">
              @{profile.alias} <span className="caret" />
            </p>
            <p className="lead">{profile.role}. Cybersécurité · Rust · Intelligence artificielle — {profile.location}.</p>
            <div className="row">
              <a className="btn btn--hot" href="#identite">
                Descendre dans l’infrastructure ↓
              </a>
              <a className="btn" href={profile.cv.web}>
                <Icon name="doc" className="size-4" /> CV en ligne
              </a>
            </div>
            <Socials />
          </div>
        </section>

        <Level i={1} side="right" title="Identité vérifiée">
          {profile.bio.map((b) => (
            <p key={b}>{b}</p>
          ))}
          <dl className="facts">
            {profile.facts.map((f) => (
              <div key={f.k}>
                <dt>{f.k}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
        </Level>

        <Level i={2} side="center" wide title="Ports ouverts">
          <p className="muted">Scan de l’arsenal · chaque baie est un service exposé.</p>
          <div className="racks">
            {rackGroups.map((g) => (
              <article key={g.id} className="rack">
                <header>
                  <span className="port">{g.port}/tcp</span>
                  <span className="open">OPEN</span>
                </header>
                <h3>{g.title}</h3>
                <ul>
                  {g.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </Level>

        <Level i={3} side="left" title="Le noyau neuronal">
          <p>
            L’IA comme multiplicateur de défense : des agents qui automatisent, des modèles qui analysent, des outils qui
            protègent.
          </p>
          <ul className="nodes">
            {aiGroup.items.map((it, k) => (
              <li key={it} style={{ '--k': k }}>
                {it}
              </li>
            ))}
          </ul>
          <p className="muted">Port {aiGroup.port} · certifié AI Agent Developer</p>
        </Level>

        <Level i={4} side="center" wide title="Opérations en cours">
          <div className="ops">
            {projects.map((p) => (
              <article key={p.id} className="op">
                <header>
                  <span>{p.ref}</span>
                  <span className={`badge badge--${p.status}`}>{STATUS[p.status] ?? p.status}</span>
                </header>
                <h3>{p.title}</h3>
                <p className="muted">{p.category}</p>
                <p>{p.summary}</p>
                <ul className="stack">
                  {p.stack.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                {p.links.length > 0 && (
                  <div className="row">
                    {p.links.map((l) => (
                      <a key={l.url} className="btn btn--sm" href={l.url} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
                        <Icon name={l.kind === 'playstore' ? 'play' : l.kind} className="size-4" /> {l.label}
                      </a>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </Level>

        <Level i={5} side="left" title="Sites immersifs pour vos clients">
          <p>
            Je conçois des sites web 3D interactifs pour les entreprises : votre activité devient une expérience. Cinq démos,
            cinq secteurs — cliquez sur un écran ou une carte.
          </p>
          <ul className="demos">
            {demos.map((d) => (
              <li key={d.slug}>
                <a href={`/demos/${d.slug}/`} target="_blank" rel="noreferrer">
                  <span className="demo-sector">{d.sector}</span>
                  <b>{d.brand}</b>
                  <span className="muted">{d.tagline}</span>
                  <span className="demo-go">ouvrir la démo ↗</span>
                </a>
              </li>
            ))}
          </ul>
        </Level>

        <Level i={6} side="left" title="Journal système">
          <ol className="log">
            {timeline.entries.map((e) => (
              <li key={e.org + e.title}>
                <time>
                  [{e.from} → {e.to ?? 'now'}]
                </time>{' '}
                <span className={e.type === 'edu' ? 'tag tag--edu' : 'tag'}>{e.type === 'edu' ? 'EDU' : 'EXP'}</span>{' '}
                <b>{e.title}</b> <span className="muted">· {e.org}</span>
                {e.detail && <p>{e.detail}</p>}
              </li>
            ))}
          </ol>
          <h3 className="sub">Certificats validés</h3>
          <ul className="certs">
            {timeline.certifications.map((c) => (
              <li key={c}>✓ {c}</li>
            ))}
          </ul>
        </Level>

        <Contact />
        <footer className="foot">
          © {YEAR} {profile.name} · {profile.alias} · session chiffrée de bout en bout
        </footer>
      </main>
    </>
  )
}
