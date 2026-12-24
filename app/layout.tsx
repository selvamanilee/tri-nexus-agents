import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TriNexus AI',
  description: 'Agent suites for software delivery and for quality & security validation.'
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
