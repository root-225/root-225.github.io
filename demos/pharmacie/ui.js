// Interface DOM : statut de garde, conseils, ordonnance (mock), fiche produit, formulaire
import { PRODUCTS, TIPS, HOURS } from './data.js'

const $ = (s, r = document) => r.querySelector(s)
const pad = (n) => String(n).padStart(2, '0')
const fmtHM = (m) => `${pad(Math.floor(m / 60))}h${pad(m % 60)}`

/* ---------- Heure d'Abidjan (UTC+0, sans changement d'heure) ---------- */
function nowAbidjan(sim) {
  const d = new Date()
  if (sim) {
    const [h, m] = sim.time.split(':').map(Number)
    const base = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m, d.getUTCSeconds()))
    const shift = (sim.dow - base.getUTCDay() + 7) % 7
    base.setUTCDate(base.getUTCDate() + shift)
    return base
  }
  return d
}

function weekIndex(d) {
  return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(1970, 0, 5)) / (7 * 864e5))
}
const isGardeWeek = (d) => weekIndex(d) % 3 === 0

export function computeStatus(d) {
  const dow = d.getUTCDay()
  const mins = d.getUTCHours() * 60 + d.getUTCMinutes()
  const hr = HOURS.find((h) => h.d === dow)
  const o = hr.open[0] * 60 + hr.open[1]
  const c = hr.close[0] * 60 + hr.close[1]
  const garde = isGardeWeek(d)
  if (mins >= o && mins < c) {
    return { open: true, garde, title: 'Ouverte', sub: `Ferme à ${fmtHM(c)}`, pill: `Ouverte · jusqu’à ${fmtHM(c)}` }
  }
  if (garde) {
    return { open: true, garde, title: 'Ouverte · garde', sub: 'Service de garde — guichet de nuit, sonnez à l’entrée', pill: 'De garde · ouverte' }
  }
  let sub
  if (mins < o) sub = `Ouvre aujourd’hui à ${fmtHM(o)}`
  else {
    const nx = HOURS.find((h) => h.d === (dow + 1) % 7)
    sub = `Rouvre demain à ${fmtHM(nx.open[0] * 60 + nx.open[1])}`
  }
  return { open: false, garde, title: 'Fermée', sub, pill: mins < o ? `Fermée · ouvre à ${fmtHM(o)}` : `Fermée · rouvre demain` }
}

export function initGarde(sim, onState) {
  const tb = $('#hoursTable tbody')
  tb.innerHTML = HOURS.map(
    (h) => `<tr data-d="${h.d}"><td>${h.label}</td><td>${fmtHM(h.open[0] * 60 + h.open[1])} – ${fmtHM(h.close[0] * 60 + h.close[1])}</td></tr>`,
  ).join('')
  const rota = $('#rota')
  const startSim = nowAbidjan(sim)
  let last = null
  function render() {
    const d = sim ? new Date(startSim.getTime() + (Date.now() - t0)) : nowAbidjan()
    const st = computeStatus(d)
    $('#gClock').textContent = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
    if (last !== st.title + st.sub) {
      last = st.title + st.sub
      $('#gState').textContent = st.title
      $('#gState').classList.toggle('closed', !st.open)
      $('#gSub').textContent = st.sub
      $('#statusPillText').textContent = st.pill
      $('#statusPill').classList.toggle('closed', !st.open)
      const badge = $('#gBadge')
      badge.hidden = !st.garde
      $('#gBadgeText').textContent = 'Pharmacie de garde cette semaine — ouverte 24 h/24'
      onState && onState(st)
    }
    tb.querySelectorAll('tr').forEach((tr) => tr.classList.toggle('today', +tr.dataset.d === d.getUTCDay()))
    // calendrier des gardes : semaine en cours + 5 suivantes
    if (!rota.children.length || rota.dataset.w !== String(weekIndex(d))) {
      rota.dataset.w = String(weekIndex(d))
      const mon = new Date(Date.UTC(1970, 0, 5) + weekIndex(d) * 7 * 864e5)
      rota.innerHTML = '<span style="background:none;border:0;padding-left:0">Gardes :</span>'
      for (let i = 0; i < 6; i++) {
        const w = new Date(mon.getTime() + i * 7 * 864e5)
        if (isGardeWeek(w)) {
          const s = document.createElement('span')
          s.textContent = `Sem. du ${w.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`
          if (i === 0) s.className = 'on'
          rota.appendChild(s)
        }
      }
    }
  }
  const t0 = Date.now()
  render()
  setInterval(render, 1000)
}

/* ---------- Conseils ---------- */
export function initTips(onChange) {
  const tabs = $('#tipTabs')
  const card = $('#tipCard')
  tabs.setAttribute('role', 'tablist')
  TIPS.forEach((t, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.role = 'tab'
    b.textContent = t.tab
    b.setAttribute('aria-selected', i === 0 ? 'true' : 'false')
    b.addEventListener('click', () => select(i))
    tabs.appendChild(b)
  })
  function select(i) {
    ;[...tabs.children].forEach((b, k) => b.setAttribute('aria-selected', k === i ? 'true' : 'false'))
    const t = TIPS[i]
    $('#tipTitle').textContent = t.title
    $('#tipList').innerHTML = t.points.map((p) => `<li>${p}</li>`).join('')
    card.classList.remove('swap')
    void card.offsetWidth
    card.classList.add('swap')
    onChange && onChange(i)
  }
  select(0)
  return select
}

/* ---------- Ordonnance (mock) ---------- */
export function initUpload() {
  const drop = $('#drop')
  const input = $('#rx')
  const idle = $('.drop__idle', drop)
  const busy = $('.drop__busy', drop)
  let timer
  function run(name) {
    clearInterval(timer)
    drop.classList.remove('ok')
    idle.hidden = true
    busy.hidden = false
    $('#rxName').textContent = name
    $('#rxMsg').textContent = 'Envoi sécurisé…'
    const bar = $('#rxBar')
    let p = 0
    timer = setInterval(() => {
      p += 4 + Math.random() * 6
      bar.style.width = Math.min(100, p) + '%'
      if (p > 40) $('#rxMsg').textContent = 'Lecture de l’ordonnance…'
      if (p >= 100) {
        clearInterval(timer)
        drop.classList.add('ok')
        $('#rxMsg').textContent = 'Ordonnance reçue · réf. ORD-2748 — un pharmacien vous rappelle sous 15 min (démo).'
      }
    }, 90)
  }
  input.addEventListener('change', () => input.files[0] && run(input.files[0].name))
  ;['dragenter', 'dragover'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over') }))
  ;['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over') }))
  drop.addEventListener('drop', (ev) => ev.dataTransfer.files[0] && run(ev.dataTransfer.files[0].name))
  drop.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.click()))
  return () => run('ordonnance-demo.jpg')
}

/* ---------- Fiche produit ---------- */
export function initProductCard({ onSelect, onClose }) {
  const empty = $('#pcEmpty')
  const full = $('#pcFull')
  let cur = -1
  function show(i) {
    cur = i
    const p = PRODUCTS[i]
    empty.hidden = true
    full.hidden = false
    $('#pcCat').textContent = p.cat
    $('#pcName').textContent = p.name
    $('#pcDesc').textContent = p.desc
    $('#pcTip').textContent = p.tip
    $('#pcPrice').textContent = p.price
    const st = $('#pcStock')
    st.textContent = p.stock
    st.classList.toggle('low', p.stock !== 'En stock')
    full.classList.remove('swap')
    void full.offsetWidth
    full.style.animation = 'swap .5s cubic-bezier(.2,.8,.2,1)'
    setTimeout(() => (full.style.animation = ''), 520)
  }
  function hide() {
    cur = -1
    empty.hidden = false
    full.hidden = true
  }
  const n = PRODUCTS.length
  $('#pcPrev').addEventListener('click', () => onSelect((cur + n - 1) % n))
  $('#pcNext').addEventListener('click', () => onSelect((cur + 1) % n))
  $('#pcClose').addEventListener('click', () => onClose())
  $('#pcFirst').addEventListener('click', () => onSelect(0))
  return { show, hide, get current() { return cur } }
}

/* ---------- Pins (hotspots) ---------- */
export function createPins(onSelect) {
  const host = $('#pins')
  return PRODUCTS.map((p, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'pin'
    b.setAttribute('aria-label', `${p.name} — voir la fiche`)
    b.innerHTML = `<span>${p.name}</span>`
    b.addEventListener('click', (e) => {
      e.stopPropagation()
      onSelect(i)
    })
    host.appendChild(b)
    return b
  })
}

/* ---------- Formulaire ---------- */
export function initForm() {
  const f = $('#cform')
  f.addEventListener('submit', (e) => {
    e.preventDefault()
    $('#cMsg').textContent = 'Merci ! (démo : rien n’a été envoyé)'
    f.reset()
  })
}
