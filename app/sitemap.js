import { SITE, ARTICLES } from '../lib/site';

export const dynamic = 'force-static';

export default function sitemap() {
  const paths = ['', 'offres/', 'references/', 'ia-en-action/', 'veille-ia/', 'signaux-faibles/', 'diagnostic-ia/', 'blog/', 'nos-applications/', 'a-propos/', 'contact/', 'mentions-legales/'];
  // Dates réelles seulement : un article porte sa date de publication ; les pages fixes n'en annoncent pas
  // (annoncer la date du build pour tout le site fait perdre sa valeur au signal).
  const articles = ARTICLES.filter((a) => a.statut === 'publie' && a.slug);
  const dernier = articles.map((a) => a.date).sort().pop();
  return [
    ...paths.map((p) => ({ url: `${SITE.url}/${p}`, ...(p === 'blog/' && dernier ? { lastModified: dernier } : {}) })),
    ...articles.map((a) => ({ url: `${SITE.url}/blog/${a.slug}/`, lastModified: a.date })),
  ];
}
