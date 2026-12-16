import './globals.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import GlossaireAjust from '../components/GlossaireAjust';
import AgentMemorandum from '../components/AgentMemorandum';
import { SITE } from '../lib/site';

export const metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: 'Memorandum AI — L’IA au cœur des PME', template: '%s · Memorandum AI' },
  description: 'Conseil, automatisation et intégration de l’IA pour les PME. Veille IA quotidienne, signaux faibles sectoriels et diagnostic IA gratuit.',
  openGraph: { type: 'website', locale: 'fr_FR', siteName: 'Memorandum AI', images: ['/logo.png'] },
  icons: { icon: '/logo-m.png' },
  alternates: { canonical: '/' },
};

// Données structurées lues par les moteurs et les agents IA : qui, où, quelles offres, quels liens d'identité.
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${SITE.url}/#organisation`,
  name: SITE.name,
  url: SITE.url,
  logo: `${SITE.url}/logo.png`,
  image: `${SITE.url}/denis-oblin.jpg`,
  description: 'Conseil et intégration de l’IA pour les dirigeants de PME et d’ETI : diagnostic offert, sprint pilote de 3 semaines sur un processus, puis déploiement. Basé à Cognac, interventions en Nouvelle-Aquitaine, Occitanie et à Paris.',
  email: SITE.email,
  priceRange: 'Diagnostic offert · sprint pilote à partir de 5 000 € HT',
  knowsAbout: ['Intelligence artificielle générative', 'Apprentissage automatique', 'Automatisation des processus', 'Agents IA', 'Claude', 'n8n', 'Transformation numérique des PME', 'AI Act'],
  founder: {
    '@type': 'Person',
    '@id': `${SITE.url}/#denis-oblin`,
    name: 'Denis Oblin',
    jobTitle: 'Consultant en data et intelligence artificielle',
    url: `${SITE.url}/a-propos/`,
    image: `${SITE.url}/denis-oblin.jpg`,
    sameAs: [SITE.linkedin],
    alumniOf: { '@type': 'CollegeOrUniversity', name: 'Télécom Paris' },
    hasCredential: { '@type': 'EducationalOccupationalCredential', name: 'Mastère spécialisé en intelligence artificielle (Télécom Paris)' },
    affiliation: { '@type': 'CollegeOrUniversity', name: 'Institut Polytechnique de Paris' },
  },
  sameAs: [SITE.linkedin],
  address: { '@type': 'PostalAddress', addressLocality: SITE.city, addressCountry: 'FR' },
  areaServed: SITE.areas.map((name) => ({ '@type': 'City', name })),
  potentialAction: { '@type': 'ReserveAction', name: 'Prendre rendez-vous', target: `${SITE.url}/contact/` },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&family=Inter:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=swap" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body>
        <a className="skip" href="#contenu">Aller au contenu</a>
        <Header />
        <main id="contenu">{children}</main>
        <Footer />
        <GlossaireAjust />
        <AgentMemorandum />
      </body>
    </html>
  );
}
