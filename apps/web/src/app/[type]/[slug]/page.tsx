import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import {
  Fiche,
  ficheMetadata,
  type FicheParams,
  type SearchParams,
} from '../../../components/wiki/Fiche';

type Props = {
  readonly params: Promise<FicheParams>;
  readonly searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  return ficheMetadata(await params, '', await searchParams);
}

export default async function FichePage({ params, searchParams }: Props): Promise<ReactElement> {
  return <Fiche params={await params} section='' search={await searchParams} />;
}
