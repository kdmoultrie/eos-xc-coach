import './globals.css';
import type { ReactNode } from 'react';
export const metadata = {
  title: 'Empower Experience Framework',
  description: 'Independent fictional-data development foundation',
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
