// app/layout.tsx
import type { Metadata } from 'next';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './styles/globals.css';

export const metadata: Metadata = {
  title: 'CHMS - Sistema de Gestão de Saúde Ocupacional',
  description: 'Sistema de Gestão de Saúde Ocupacional',
  icons: {
    icon: '/continental-mark.png',
    shortcut: '/continental-mark.png',
    apple: '/continental-mark.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-br">
      <body>{children}</body>
    </html>
  );
}
