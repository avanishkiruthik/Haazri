// Lets teachers and parents "Add to home screen" and open Haazri like an app.
export default function manifest() {
  return {
    name: 'Haazri',
    short_name: 'Haazri',
    description: 'Simple school attendance',
    start_url: '/',
    display: 'standalone',
    background_color: '#F3F4F8',
    theme_color: '#2B3FA0',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
