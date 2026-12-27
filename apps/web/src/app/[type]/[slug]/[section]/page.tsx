import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactElement } from 'react';
import {
  Fiche,
  ficheMetadata,
  type FicheParams,
  type SearchParams,
} from '../../../../components/wiki/Fiche';
import { isSlug } from '../../../../lib/slug';

type Params = FicheParams & { readonly section: string; };
type Props = { readonly params: Promise<Params>; readonly searchParams: Promise<SearchParams>; };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { section, ...fiche } = await params;
  return ficheMetadata(fiche, section, await searchParams);
}

export default async function FicheTabPage({ params, searchParams }: Props): Promise<ReactElement> {
  const { section, ...fiche } = await params;
  if (!isSlug(section)) notFound();
  return <Fiche params={fiche} section={section} search={await searchParams} />;
}
