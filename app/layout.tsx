import './reset.css';
import './globals.css';
import type { ReactNode } from 'react';
import { AppShell } from '../components/shell';
import { THEME_PREPAINT_SCRIPT } from '../components/theme';

export const metadata = {
  title: 'Empower Experience Framework',
  description: 'Independent fictional-data development foundation',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the saved appearance before first paint (no light flash for dark users). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_PREPAINT_SCRIPT }} />
        {/* No favicon asset is approved yet; an empty icon avoids a 404 request. */}
        <link rel="icon" href="data:," />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
