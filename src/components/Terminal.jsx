import { useEffect, useRef, useState } from 'react'
import profile from '../data/profile.json'
import projects from '../data/projects.json'
import skills from '../data/skills.json'
import demos from '../data/demos.json'

const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

const COMMANDS = {
  help: () => 'commandes : whoami · skills · projects · demos · contact · goto b0..b7 · nmap · clear · exit',
  whoami: () => `${profile.alias} — ${profile.name}\n${profile.role}\n${profile.location}`,
  skills: () => skills.map((s) => `${String(s.port).padStart(5)}/tcp open  ${s.title}`).join('\n'),
  demos: () => demos.map((d) => `${d.sector.padEnd(11)} ${d.brand.padEnd(18)} /demos/${d.slug}/`).join('\n'),
  projects: () => projects.map((p) => `${p.ref}  ${p.status.padEnd(5)} ${p.title}`).join('\n'),
  contact: () => [`mail  ${profile.email}`, ...profile.socials.map((s) => `${s.label.padEnd(5)} ${s.url}`)].join('\n'),
  nmap: () =>
    `Starting Nmap scan on ${profile.alias}.local\n` +
    skills.map((s) => `${s.port}/tcp  open  ${s.id}`).join('\n') +
    '\nHost is up. Motivation: 100%.',
  sudo: () => `${profile.alias} n'est pas dans le fichier sudoers. Cet incident sera signalé. 🙂`,
  goto: (arg) => {
    const map = { b0: 'perimetre', b1: 'identite', b2: 'competences', b3: 'ia', b4: 'projets', b5: 'studio', b6: 'journal', b7: 'contact' }
    const id = map[arg?.toLowerCase()] ?? arg
    if (!document.getElementById(id ?? '')) return 'usage : goto b0..b7'
    go(id)
    return `→ ${id}`
  },
}

export default function Terminal({ onClose }) {
  const [hist, setHist] = useState([{ c: null, out: `connecté à ${profile.alias}@abidjan · tapez "help"` }])
  const [v, setV] = useState('')
  const input = useRef(null)
  const end = useRef(null)

  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [hist])
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const run = (e) => {
    e.preventDefault()
    const [cmd, ...args] = v.trim().split(/\s+/)
    setV('')
    if (!cmd) return
    if (cmd === 'clear') return setHist([])
    if (cmd === 'exit') return onClose()
    const f = COMMANDS[cmd.toLowerCase()]
    setHist((h) => [...h, { c: v, out: f ? f(args[0]) : `${cmd}: commande introuvable` }])
  }

  return (
    <div className="term" role="dialog" aria-label="Terminal" onClick={() => input.current?.focus()}>
      <div className="term-bar">
        <span>root@{profile.alias}: ~</span>
        <button type="button" onClick={onClose} aria-label="Fermer le terminal">
          ×
        </button>
      </div>
      <div className="term-body">
        {hist.map((h, i) => (
          <div key={i}>
            {h.c && <p className="term-cmd">$ {h.c}</p>}
            <pre>{h.out}</pre>
          </div>
        ))}
        <form onSubmit={run} className="term-in">
          <span>$</span>
          <input
            ref={input}
            value={v}
            onChange={(e) => setV(e.target.value)}
            aria-label="Commande"
            autoComplete="off"
            spellCheck="false"
          />
        </form>
        <div ref={end} />
      </div>
    </div>
  )
}
