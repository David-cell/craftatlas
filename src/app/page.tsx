import MapExperience from '@/components/MapExperience';
import { craftsDatabase } from '@/data/craftsDatabase';

export const metadata = {
  title: 'World Craft Map | CraftAtlas',
};

export default function Page() {
  return <MapExperience crafts={craftsDatabase} />;
}
