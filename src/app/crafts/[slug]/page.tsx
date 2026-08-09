import Link from 'next/link';
import { craftsDatabase } from '@/data/craftsDatabase';
import SiteNav from '@/components/SiteNav';
import CraftDetailContent from '@/components/CraftDetailContent';

export function generateStaticParams() {
  return craftsDatabase.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const craft = craftsDatabase.find((c) => c.slug === slug);
  return {
    title: craft ? `${craft.nameEn} | CraftAtlas` : 'Craft Detail | CraftAtlas',
  };
}

export default async function CraftDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const craft = craftsDatabase.find((c) => c.slug === slug);

  if (!craft) {
    return (
      <div className="sub-page">
        <SiteNav />
        <main className="detail-page">
          <div className="detail-not-found">
            <h1>Craft not found</h1>
            <p>The craft you are looking for does not exist in our database.</p>
            <Link href="/crafts" className="detail-back-link">
              ← Back to all crafts
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // Related crafts: same category or same country, excluding current
  const related = craftsDatabase
    .filter(
      (c) =>
        c.slug !== craft.slug &&
        (c.category === craft.category || c.country === craft.country),
    )
    .slice(0, 6);

  return (
    <div className="sub-page">
      <SiteNav />
      <main className="detail-page">
        <CraftDetailContent craft={craft} related={related} />
      </main>
    </div>
  );
}
