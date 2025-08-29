import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'TradeQuest - Trading Journal',
  description: 'Professional trading journal and performance analytics',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
