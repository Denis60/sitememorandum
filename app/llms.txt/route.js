import { SITE, REFERENCES, PUBLISHED } from '../../lib/site';

// /llms.txt : résumé du site pour les assistants et agents IA (format proposé sur llmstxt.org).
// Généré au build à partir des mêmes contenus que les pages : seules les références « enLigne » et les articles publiés y figurent.
export const dynamic = 'force-static';

export function GET() {
  const u = (p) => `${SITE.url}${p}`;
  const refs = REFERENCES.map((r) => {
    const chiffre = r.big ? ` Résultat clé : ${r.big} ${r.bigTxt}.` : '';
    return `- [${r.nom || r.who} — ${r.titre}](${u('/references/')}) : ${r.secteur}. ${r.statut}.${chiffre}`;
  });
  const articles = PUBLISHED.map((a) => `- [${a.titre}](${u(`/blog/${a.slug}/`)}) (${a.date}) : ${a.accroche}`);

  const txt = `# ${SITE.name}

> Conseil et intégration de l’intelligence artificielle pour les dirigeants de PME et d’ETI. Cabinet fondé par Denis Oblin, basé à ${SITE.city} (Charente). Interventions à ${SITE.areas.join(', ')} et à distance. Méthode : partir du métier, livrer vite un premier usage réel, rendre les équipes autonomes.

Fondateur : Denis Oblin, intégrateur d’IA prédictive et générative depuis 2014, mastère spécialisé en IA (Télécom Paris), enseignant de la transformation IA à l’Institut Polytechnique de Paris, ambassadeur du programme Osez l’IA (ministère de l’Économie). Profil : ${SITE.linkedin}

## Offres et prix

- Diagnostic de potentiel IA : offert, environ 1 semaine. Un agent IA interroge la direction et les équipes, repère les irritants et chiffre les gains possibles ; restitution orale et rapport. ${u('/diagnostic-ia/')}
- Sprint pilote (un processus transformé) : à partir de 5 000 € HT, environ 3 semaines. Prototype testé sur des dossiers réels, formation par l’exemple, bilan du temps gagné et des coûts complets. ${u('/offres/')}
- Déploiement (l’IA dans plusieurs services) : sur devis, 1 à 3 mois. ${u('/offres/')}

Engagements : les outils construits appartiennent au client et restent modifiables ; dépendance à un modèle d’IA limitée ; accord de confidentialité possible avant tout échange de documents.

## Prendre contact

- Prendre rendez-vous (premier échange gratuit) : ${u('/contact/')}
- Demander le diagnostic offert : ${u('/diagnostic-ia/')}
- E-mail : ${SITE.email}
- Un assistant conversationnel est disponible sur toutes les pages du site.

## Références

${refs.join('\n')}

## Pages principales

- [Offres](${u('/offres/')}) : déroulé d’une mission, trois niveaux d’intervention, questions fréquentes (données, hébergement, propriété, AI Act, financements).
- [Références](${u('/references/')}) : missions réalisées, problème, solution, résultat.
- [L’IA en action](${u('/ia-en-action/')}) : veille IA quotidienne, signaux faibles sectoriels, diagnostic IA.
- [Nos applications](${u('/nos-applications/')})
- [À propos](${u('/a-propos/')})

## Articles

${articles.join('\n')}
`;
  return new Response(txt, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
