import './globals.css';

export const metadata = {
  title: 'Haazri',
  description: 'Simple school attendance for teachers, parents and principals',
  appleWebApp: { capable: true, title: 'Haazri' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2B3FA0',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700&family=Figtree:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
