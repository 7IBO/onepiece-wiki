/** The two pages images go online with (ADR-107, ADR-152): who they belong to, and how to have one removed. */
import type { Locale } from './chrome';
import { CONTACT, type LegalNotice } from './legal';

const TAKEDOWN: Record<Locale, LegalNotice> = {
  fr: {
    title: 'Retrait d’une image',
    lead: 'Une image t’appartient et tu ne veux pas la voir ici ? Elle est retirée sous 48 heures.',
    sections: [
      {
        title: 'Écrire',
        lines: [
          `Écris à ${CONTACT} avec l’adresse de la page et l’image concernée.`,
          'Dis à quel titre tu écris : auteur, éditeur, studio ou représentant. Aucun formulaire ni courrier n’est nécessaire.',
        ],
      },
      {
        title: 'Ce qui se passe ensuite',
        lines: [
          'L’image est retirée sous 48 heures, sans discussion, puis tu reçois une réponse.',
          'La demande peut aussi porter sur toutes les images d’un même ayant droit.',
        ],
      },
    ],
  },
  en: {
    title: 'Removing an image',
    lead: 'Is one of these images yours, and you want it removed? It is done within 48 hours.',
    sections: [
      {
        title: 'Write to us',
        lines: [
          `Write to ${CONTACT} with the address of the page and the image concerned.`,
          'Say in what capacity you write: author, publisher, studio or representative. No form or letter is needed.',
        ],
      },
      {
        title: 'What happens next',
        lines: [
          'The image is removed within 48 hours, without argument, and you get an answer.',
          'A request can also cover every image of one rights holder.',
        ],
      },
    ],
  },
};

const CREDITS: Record<Locale, LegalNotice> = {
  fr: {
    title: 'Crédits des images',
    lead:
      'Les images de One Piece appartiennent à leurs auteurs. Le wiki les montre pour qu’on reconnaisse qui ou quoi une page décrit.',
    sections: [
      {
        title: 'Droits',
        lines: [
          'One Piece © Eiichiro Oda / Shueisha, Toei Animation. Le wiki ne revendique aucun droit sur ces images.',
          'Le wiki est gratuit, sans publicité et sans don.',
        ],
      },
      {
        title: 'Le crédit de chaque image',
        lines: [
          'En bas d’une fiche, un clic sur une image dit à qui elle appartient et d’où elle vient.',
          `Pour faire retirer une image, écris à ${CONTACT} : c’est fait sous 48 heures.`,
        ],
      },
    ],
  },
  en: {
    title: 'Image credits',
    lead:
      'The images of One Piece belong to their authors. The wiki shows them to tell who or what a page is about.',
    sections: [
      {
        title: 'Rights',
        lines: [
          'One Piece © Eiichiro Oda / Shueisha, Toei Animation. The wiki claims no right on these images.',
          'The wiki is free, with no ads and no donations.',
        ],
      },
      {
        title: 'The credit of each image',
        lines: [
          'At the foot of a page, a click on an image tells who it belongs to and where it comes from.',
          `To have an image removed, write to ${CONTACT}: it is done within 48 hours.`,
        ],
      },
    ],
  },
};

export function takedownNotice(locale: Locale): LegalNotice {
  return TAKEDOWN[locale];
}

/** While the switch is off, the page says so instead of describing images nobody sees. */
const NO_IMAGE: Record<Locale, string> = {
  fr: 'Aucune image de One Piece n’est affichée pour l’instant.',
  en: 'No image of One Piece is shown for now.',
};

export function creditsNotice(locale: Locale, shown: boolean): LegalNotice {
  const notice = CREDITS[locale];
  return shown
    ? notice
    : { title: notice.title, lead: NO_IMAGE[locale], sections: notice.sections.slice(0, 1) };
}
