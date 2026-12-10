/**
 * The legal notice, in both locales. The publisher's details come from
 * 7IBO/socle (`entreprise/identite.md`): every app of the maintainer is
 * published by his sole proprietorship, free or not (decision of
 * 2026-11-24). The French text is the one the law asks for; the English
 * one says the same.
 */
import type { Locale } from './chrome';

export type LegalSection = {
  readonly title: string;
  readonly lines: readonly string[];
};

export type LegalNotice = {
  readonly title: string;
  readonly lead: string;
  readonly sections: readonly LegalSection[];
};

export const CONTACT = 'hello@7ibo.dev';
const ADDRESS = '24 avenue Monnot, 71100 Chalon-sur-Saône, France';
const HOST = 'Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States (vercel.com)';

const NOTICES: Record<Locale, LegalNotice> = {
  fr: {
    title: 'Mentions légales',
    lead: 'Qui publie ce wiki, où il est hébergé, et ce qu’il garde de ta visite.',
    sections: [
      {
        title: 'Éditeur',
        lines: [
          'Thibault Fayard, entrepreneur individuel (EI), au régime de la micro-entreprise.',
          'SIREN 949 130 231. TVA intracommunautaire FR34949130231.',
          ADDRESS,
          `Contact : ${CONTACT}`,
          'Directeur de la publication : Thibault Fayard.',
        ],
      },
      {
        title: 'Hébergeur',
        lines: [HOST.replace('United States', 'États-Unis')],
      },
      {
        title: 'Propriété intellectuelle',
        lines: [
          'One Piece © Eiichiro Oda / Shueisha, Toei Animation. Ce wiki est un projet de fans, sans lien avec les ayants droit.',
          'Les faits sont rédigés par la communauté et chaque valeur cite sa source. Pour signaler un contenu ou demander son retrait, écris à l’adresse de contact.',
        ],
      },
      {
        title: 'Cookies et données',
        lines: [
          'Le wiki ne demande aucun compte et ne mesure pas son audience. Comme tout hébergeur, Vercel garde un temps les journaux techniques des requêtes, adresse IP comprise.',
          'Il dépose trois cookies techniques, gardés un an sur ton appareil : ta progression dans l’œuvre, ta langue, et le fait d’avoir vu le message d’accueil. Ils ne servent qu’à afficher les pages.',
        ],
      },
    ],
  },
  en: {
    title: 'Legal notice',
    lead: 'Who publishes this wiki, where it is hosted, and what it keeps from your visit.',
    sections: [
      {
        title: 'Publisher',
        lines: [
          'Thibault Fayard, sole proprietor registered in France as a micro-entreprise.',
          'SIREN 949 130 231. EU VAT number FR34949130231.',
          ADDRESS,
          `Contact: ${CONTACT}`,
          'Publication director: Thibault Fayard.',
        ],
      },
      {
        title: 'Host',
        lines: [HOST],
      },
      {
        title: 'Intellectual property',
        lines: [
          'One Piece © Eiichiro Oda / Shueisha, Toei Animation. This wiki is a fan project, not affiliated with the rights holders.',
          'The facts are written by the community and every value cites its source. To report content or ask for its removal, write to the contact address.',
        ],
      },
      {
        title: 'Cookies and data',
        lines: [
          'The wiki asks for no account and does not measure its audience. Like any host, Vercel keeps the technical request logs for a while, IP address included.',
          'It sets three technical cookies, kept for a year on your device: your progress in the story, your language, and whether you have seen the welcome message. They are only used to display the pages.',
        ],
      },
    ],
  },
};

export function legalNotice(locale: Locale): LegalNotice {
  return NOTICES[locale];
}
