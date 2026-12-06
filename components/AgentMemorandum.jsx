'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Agent Memorandum : l'assistant IA du site (workflow n8n « Agent Memorandum »).
// Il aide le visiteur à préciser son besoin, cite nos références, identifie l'entreprise,
// propose un rendez-vous, le diagnostic ou un service, et prépare une fiche pour Denis Oblin.
// Le rendez-vous et le diagnostic passent par le service Diag IA, comme sur la page Contact.
const API = process.env.NEXT_PUBLIC_AGENT_API_URL || 'https://n8n-memorandum.app.n8n.cloud/webhook/agent-memorandum';
const DIAG = (process.env.NEXT_PUBLIC_DIAG_API_URL || 'https://diag-ia-backend.onrender.com').replace(/\/$/, '');
const TURNSTILE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
const CONTACT = 'denis.oblin@memorandum-ai.com';
const CLE = 'agent-memorandum-v1';
const ACCUEIL = 'Bonjour, je suis l’assistant IA de Memorandum AI. Je peux vous aider à préciser un besoin, vous montrer ce que nous avons fait dans des situations proches, ou organiser un échange avec Denis Oblin. Qu’est-ce qui vous amène ?';
const SUGGESTIONS = [
  'J’ai un projet d’IA à préciser',
  'Qu’avez-vous fait pour des PME comme la mienne ?',
  'Je voudrais parler à Denis Oblin',
];
const SECOURS = `Le service ne répond pas pour le moment. Vous pouvez écrire à Denis Oblin : ${CONTACT}`;

const fmtJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const fmtHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Comme la page Contact : au plus 3 créneaux par jour, tirés au hasard mais stables d'une visite à l'autre.
const rang = (c) => { let h = 2166136261; for (const ch of `memorandum:${c}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const limiter = (jours) => jours.map((j) => ({ ...j, creneaux: [...j.creneaux].sort((a, b) => rang(a) - rang(b)).slice(0, 3).sort() })).filter((j) => j.creneaux.length);
const emailOk = (v) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v);

function nouvelId() {
  try { return crypto.randomUUID().replace(/-/g, '').slice(0, 32); } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
}
function lire() {
  try { const v = JSON.parse(window.sessionStorage.getItem(CLE) || 'null'); if (v && v.session && Array.isArray(v.msgs)) return v; } catch { /* rien */ }
  return null;
}
function ecrire(v) { try { window.sessionStorage.setItem(CLE, JSON.stringify(v)); } catch { /* navigation privée */ } }

// Texte simple → paragraphes ; les adresses du site deviennent des liens.
function Texte({ t }) {
  return String(t).split(/\n+/).map((p, i) => (
    <p key={i}>{p.split(/(https:\/\/memorandum-ai\.com\/[\w\-/#]*)/g).map((m, k) => (
      /^https:\/\/memorandum-ai\.com\//.test(m) ? <a key={k} href={m.replace('https://memorandum-ai.com', '')}>{m.replace('https://', '')}</a> : m
    ))}</p>
  ));
}

// Widget anti-robot Cloudflare Turnstile (le même que sur la page Contact).
function useTurnstile(actif) {
  const ref = useRef(null);
  const widget = useRef(null);
  const token = useRef('');
  useEffect(() => {
    if (!TURNSTILE_KEY || !actif) return undefined;
    let annule = false;
    const rendre = () => {
      if (annule || !window.turnstile || !ref.current || widget.current !== null) return;
      widget.current = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_KEY, language: 'fr', size: 'flexible',
        callback: (t) => { token.current = t; },
        'expired-callback': () => { token.current = ''; },
        'error-callback': () => { token.current = ''; },
      });
    };
    if (window.turnstile) rendre();
    else {
      let s = document.getElementById('cf-turnstile-script');
      if (!s) {
        s = document.createElement('script');
        s.id = 'cf-turnstile-script';
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener('load', rendre);
    }
    return () => {
      annule = true;
      try { if (window.turnstile && widget.current !== null) window.turnstile.remove(widget.current); } catch { /* rien */ }
      widget.current = null;
    };
  }, [actif]);
  const reset = () => {
    token.current = '';
    try { if (window.turnstile && widget.current !== null) window.turnstile.reset(widget.current); } catch { /* rien */ }
  };
  return { ref, token, reset };
}

// --- Carte : créneaux de Denis Oblin et réservation -------------------------------------------
function CarteRdv({ action, onFait }) {
  const p = action.prefill || {};
  const [etat, setEtat] = useState('chargement'); // chargement | pret | vide | indisponible | envoi
  const [jours, setJours] = useState([]);
  const [choix, setChoix] = useState('');
  const [notice, setNotice] = useState('');
  const ts = useTurnstile(etat === 'pret' || etat === 'envoi');

  const charger = useCallback(async () => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 60000);
      const r = await fetch(`${DIAG}/v1/public/creneaux`, { credentials: 'omit', signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!r.ok) throw new Error(String(r.status));
      const js = limiter((await r.json()).jours || []);
      setJours(js);
      setEtat(js.length ? 'pret' : 'vide');
    } catch { setEtat('indisponible'); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function reserver(e) {
    e.preventDefault();
    const f = e.currentTarget;
    const nom = f.nom.value.trim();
    const email = f.email.value.trim().toLowerCase();
    const entreprise = f.entreprise.value.trim();
    if (!choix) { setNotice('Choisissez un créneau.'); return; }
    if (!nom) { setNotice('Merci d’indiquer votre nom.'); return; }
    if (!emailOk(email)) { setNotice('Adresse e-mail invalide.'); return; }
    if (f.website.value) { onFait({ debut: choix, nom, email, entreprise }); return; }
    setNotice('');
    setEtat('envoi');
    let code = '';
    let status = 0;
    try {
      const r = await fetch(`${DIAG}/v1/public/rendez-vous`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
        body: JSON.stringify({ debut: choix, nom, email, entreprise, message: action.motif || '', turnstile_token: ts.token.current }),
      });
      status = r.status;
      try { code = (await r.json()).code || ''; } catch { code = ''; }
    } catch { status = 0; }
    if (status === 200 && code === 'rendez_vous_confirme') { onFait({ debut: choix, nom, email, entreprise }); return; }
    setEtat('pret');
    ts.reset();
    if (code === 'email_invalide') setNotice('Adresse e-mail invalide.');
    else if (code === 'nom_requis') setNotice('Merci d’indiquer votre nom.');
    else if (code === 'creneau_indisponible') { setNotice('Ce créneau vient d’être pris. Choisissez-en un autre.'); setChoix(''); charger(); }
    else if (code === 'captcha_invalide') setNotice('Vérification anti-robot échouée, merci de réessayer.');
    else if (code === 'trop_de_demandes') setNotice(`Trop de demandes. Écrivez-nous à ${CONTACT}.`);
    else setNotice(`La réservation n’a pas abouti. Réessayez ou écrivez-nous à ${CONTACT}.`);
  }

  if (etat === 'chargement') return <div className="agent-carte"><p className="muted">Chargement des disponibilités…</p></div>;
  if (etat === 'vide' || etat === 'indisponible') {
    return (
      <div className="agent-carte">
        <p>{etat === 'vide' ? 'Aucun créneau libre dans les trois prochaines semaines.' : 'L’agenda est momentanément indisponible.'} Écrivez à Denis Oblin : <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
      </div>
    );
  }
  return (
    <form className="agent-carte" onSubmit={reserver}>
      <strong>Rendez-vous de 30 minutes sur Teams</strong>
      <div className="agent-jours">
        {jours.map((j) => (
          <div key={j.jour}>
            <p className="small">{cap(fmtJour.format(new Date(j.creneaux[0])))}</p>
            <div className="agent-creneaux">
              {j.creneaux.map((c) => (
                <button key={c} type="button" className={`chip${choix === c ? ' on' : ''}`} aria-pressed={choix === c} onClick={() => setChoix(c)}>{fmtHeure.format(new Date(c))}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <label>Nom<input name="nom" defaultValue={p.nom || ''} autoComplete="name" required /></label>
      <label>E-mail<input name="email" type="email" defaultValue={p.email || ''} autoComplete="email" required /></label>
      <label>Entreprise<input name="entreprise" defaultValue={p.entreprise || ''} autoComplete="organization" /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="sr-only" aria-hidden="true" />
      <div ref={ts.ref} />
      {notice ? <p className="agent-notice" role="alert">{notice}</p> : null}
      <button type="submit" className="btn gold" disabled={etat === 'envoi' || !choix}>{etat === 'envoi' ? 'Réservation…' : choix ? `Réserver le ${fmtJour.format(new Date(choix))} à ${fmtHeure.format(new Date(choix))}` : 'Choisissez un créneau'}</button>
    </form>
  );
}

// --- Carte : diagnostic IA offert ------------------------------------------------------------
function CarteDiag({ action, onFait }) {
  const p = action.prefill || {};
  const [etat, setEtat] = useState('pret'); // pret | envoi
  const [notice, setNotice] = useState('');
  const ts = useTurnstile(true);

  async function envoyer(e) {
    e.preventDefault();
    const f = e.currentTarget;
    const email = f.email.value.trim().toLowerCase();
    const secteur = f.secteur.value.trim().replace(/\s+/g, ' ');
    if (!emailOk(email)) { setNotice('Adresse e-mail invalide.'); return; }
    if (secteur.length < 2) { setNotice('Merci d’indiquer votre secteur d’activité.'); return; }
    if (!f.consentement.checked) { setNotice('Merci de cocher la case de consentement.'); return; }
    setNotice('');
    setEtat('envoi');
    const body = { email, secteur, consentement: true, turnstile_token: ts.token.current, page: window.location.origin + window.location.pathname };
    if (/^\d{9}$/.test(p.siren || '')) body.siren = p.siren;
    let status = 0;
    let code = '';
    try {
      const r = await fetch(`${DIAG}/v1/public/demandes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'strict-origin' });
      status = r.status;
      try { code = (await r.json()).code || ''; } catch { code = ''; }
    } catch { status = 0; }
    if (status === 202 && code === 'confirmation_envoyee') { onFait({ email }); return; }
    setEtat('pret');
    ts.reset();
    if (code === 'email_invalide') setNotice('Adresse e-mail invalide.');
    else if (code === 'captcha_invalide') setNotice('Vérification anti-robot échouée, merci de réessayer.');
    else if (code === 'secteur_requis') setNotice('Merci d’indiquer votre secteur d’activité.');
    else setNotice(`La demande n’a pas abouti. Réessayez ou écrivez-nous à ${CONTACT}.`);
  }

  return (
    <form className="agent-carte" onSubmit={envoyer}>
      <strong>Diagnostic IA offert{p.entreprise ? ` — ${p.entreprise}` : ''}</strong>
      <label>E-mail professionnel<input name="email" type="email" defaultValue={p.email || ''} autoComplete="email" required /></label>
      <label>Secteur d’activité<input name="secteur" defaultValue={p.secteur || ''} required /></label>
      <label className="check">
        <input name="consentement" type="checkbox" required />
        <span>J’accepte que Memorandum AI traite mon adresse e-mail et les informations publiques de mon entreprise pour réaliser le diagnostic demandé. Données conservées 6 mois au plus. <a href="/mentions-legales/#donnees">Politique de confidentialité</a></span>
      </label>
      <div ref={ts.ref} />
      {notice ? <p className="agent-notice" role="alert">{notice}</p> : null}
      <button type="submit" className="btn gold" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Envoi…' : 'Demander le diagnostic'}</button>
    </form>
  );
}

// --- Carte : service (ClubIA, Entremise, Kairos) -------------------------------------------------
function CarteService({ action, onOuvert }) {
  return (
    <div className="agent-carte">
      <strong>{action.titre}</strong>
      <p>{action.texte}</p>
      {action.url
        ? <a className="btn gold" href={action.url} target="_blank" rel="noopener noreferrer" onClick={() => onOuvert(action.service)}>{action.lien || 'Découvrir'}</a>
        : <p className="small muted">Votre intérêt est noté pour Denis Oblin.</p>}
    </div>
  );
}

// --- Bulle et fenêtre de conversation ----------------------------------------------------------
export default function AgentMemorandum() {
  const [ouvert, setOuvert] = useState(false);
  const [conv, setConv] = useState(null); // { session, msgs, etat, sig }
  const [saisie, setSaisie] = useState('');
  const [attente, setAttente] = useState(false);
  const fil = useRef(null);
  const champ = useRef(null);
  const convRef = useRef(null);
  convRef.current = conv;

  useEffect(() => { setConv(lire() || { session: nouvelId(), msgs: [{ role: 'assistant', content: ACCUEIL }], etat: '', sig: '' }); }, []);
  useEffect(() => { if (conv) ecrire(conv); }, [conv]);
  useEffect(() => { if (fil.current) fil.current.scrollTop = fil.current.scrollHeight; }, [conv, attente, ouvert]);
  useEffect(() => { if (ouvert && champ.current && window.matchMedia('(min-width: 641px)').matches) champ.current.focus(); }, [ouvert]);

  const appeler = useCallback(async (corps) => {
    const c = convRef.current;
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 90000);
    try {
      const r = await fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ session: c.session, page: window.location.pathname, etat: c.etat, sig: c.sig, ...corps }),
      });
      const d = await r.json().catch(() => ({}));
      return { ok: r.ok, ...d };
    } catch { return { ok: false }; } finally { clearTimeout(minuteur); }
  }, []);

  const envoyer = useCallback(async (texte) => {
    const q = String(texte || '').trim();
    const c = convRef.current;
    if (!q || attente || !c) return;
    const historique = c.msgs.slice(-16).map((m) => ({ role: m.role, content: m.content }));
    setConv((x) => ({ ...x, msgs: [...x.msgs, { role: 'user', content: q }] }));
    setSaisie('');
    setAttente(true);
    const d = await appeler({ message: q, history: historique });
    setAttente(false);
    setConv((x) => ({
      ...x,
      etat: d.etat || x.etat,
      sig: d.sig || x.sig,
      msgs: [...x.msgs, { role: 'assistant', content: d.reponse || SECOURS, actions: Array.isArray(d.actions) ? d.actions : [] }],
    }));
  }, [appeler, attente]);

  // Événement transmis à l'agent (réservation, demande de diagnostic, lien ouvert) : met à jour sa fiche.
  const signaler = useCallback(async (evenement, noteAgent, indexMsg, indexAction) => {
    setConv((x) => {
      const msgs = x.msgs.map((m, i) => (i !== indexMsg ? m : { ...m, actions: (m.actions || []).map((a, j) => (j === indexAction ? { ...a, fait: true } : a)) }));
      if (noteAgent) msgs.push({ role: 'assistant', content: noteAgent });
      return { ...x, msgs };
    });
    const d = await appeler({ evenement });
    if (d.etat && d.sig) setConv((x) => ({ ...x, etat: d.etat, sig: d.sig }));
  }, [appeler]);

  // Ouverture depuis un bouton de la page (ex. « Interroger nos références » sur l'accueil).
  useEffect(() => {
    const ouvrir = (e) => {
      setOuvert(true);
      const q = e && e.detail && e.detail.question;
      const c = convRef.current;
      if (q && c && c.msgs.length <= 1) setTimeout(() => envoyer(q), 50);
    };
    window.addEventListener('agent:ouvrir', ouvrir);
    return () => window.removeEventListener('agent:ouvrir', ouvrir);
  }, [envoyer]);

  function recommencer() {
    setConv({ session: nouvelId(), msgs: [{ role: 'assistant', content: ACCUEIL }], etat: '', sig: '' });
    setSaisie('');
  }

  if (!conv) return null;
  const debut = conv.msgs.length <= 1;
  return (
    <>
      <button type="button" className={`chatref-bouton${ouvert ? ' ouvert' : ''}`} onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} aria-controls="agent-memorandum">
        {ouvert ? 'Fermer' : 'Une question ? Parlons-en'}
      </button>
      {ouvert ? (
        <section id="agent-memorandum" className="chatref agent" aria-label="Assistant IA de Memorandum AI">
          <header>
            <button type="button" className="chatref-fermer" onClick={() => setOuvert(false)} aria-label="Fermer l’assistant">×</button>
            <strong>L’assistant de Memorandum AI</strong>
            <span>Vous dialoguez avec une IA. Ce que vous lui confiez sert à préparer votre échange avec Denis Oblin. <a href="/mentions-legales/#donnees">Confidentialité</a>{!debut ? <> · <button type="button" className="agent-lien" onClick={recommencer}>Nouvelle conversation</button></> : null}</span>
          </header>
          <div className="chatref-fil" ref={fil} aria-live="polite">
            {conv.msgs.map((m, i) => (
              <div key={i} className="agent-bloc">
                <div className={`chatref-msg ${m.role === 'user' ? 'moi' : 'ia'}`}>{m.role === 'user' ? <p>{m.content}</p> : <Texte t={m.content} />}</div>
                {(m.actions || []).map((a, j) => {
                  if (a.fait) return null;
                  if (a.type === 'rdv') {
                    return <CarteRdv key={j} action={a} onFait={(r) => signaler({ type: 'rdv_pris', ...r }, `C’est noté : rendez-vous avec Denis Oblin le ${fmtJour.format(new Date(r.debut))} à ${fmtHeure.format(new Date(r.debut))}. L’invitation Teams arrive dans votre boîte mail.`, i, j)} />;
                  }
                  if (a.type === 'diagnostic') {
                    return <CarteDiag key={j} action={a} onFait={(r) => signaler({ type: 'diagnostic_demande', email: r.email }, `Merci ! Un e-mail de confirmation vient d’être envoyé à ${r.email}. Cliquez sur le lien qu’il contient pour lancer la préparation de votre diagnostic. Pensez à vérifier vos indésirables.`, i, j)} />;
                  }
                  if (a.type === 'service') {
                    return <CarteService key={j} action={a} onOuvert={(s) => signaler({ type: 'service_ouvert', service: s }, '', i, -1)} />;
                  }
                  return null;
                })}
              </div>
            ))}
            {debut ? (
              <div className="chatref-suggestions">
                {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => envoyer(s)}>{s}</button>)}
              </div>
            ) : null}
            {attente ? <div className="chatref-msg ia attente"><p>L’assistant réfléchit…</p></div> : null}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); envoyer(saisie); }}>
            <label htmlFor="agent-saisie" className="sr-only">Votre message</label>
            <input id="agent-saisie" ref={champ} value={saisie} onChange={(e) => setSaisie(e.target.value)} maxLength={1200} placeholder="Votre message" autoComplete="off" />
            <button type="submit" className="btn gold" disabled={attente || !saisie.trim()}>Envoyer</button>
          </form>
        </section>
      ) : null}
    </>
  );
}

// Bouton à placer dans une page pour ouvrir l'assistant, éventuellement avec une première question.
export function OuvrirAgent({ children, question, className = 'btn gold' }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent('agent:ouvrir', { detail: { question } }))}>
      {children}
    </button>
  );
}
