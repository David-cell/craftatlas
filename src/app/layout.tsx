import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { LangProvider } from '@/components/LangContext';

export const metadata: Metadata = {
  title: 'CraftAtlas — 世界手工技艺地图',
  description: 'Explore traditional handicrafts from around the world on an interactive dark map.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh">
      <body>
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
