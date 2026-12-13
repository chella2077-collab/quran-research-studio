import { StudioShell } from '@/components/StudioShell';
import { getAllSurahs, getQuranAyahRange } from '@/lib/api/quran';

export default async function HomePage() {
  const surahs = getAllSurahs();
  const initialMatches = await getQuranAyahRange(19, 59, 59);
  const initialAyah = initialMatches[0];

  return <StudioShell surahs={surahs} initialAyah={initialAyah} />;
}
