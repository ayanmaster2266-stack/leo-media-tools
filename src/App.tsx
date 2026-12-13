import { useEffect, useState } from 'react';
import type { PageRoute, ServerCapabilities } from './types/media';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { VideoToolsPage } from './pages/VideoToolsPage';
import { AudioToolsPage } from './pages/AudioToolsPage';
import { FileConverterPage } from './pages/FileConverterPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { LegalPage } from './pages/LegalPages';

const VALID_ROUTES = new Set<PageRoute>([
  '/',
  '/video-tools',
  '/audio-tools',
  '/file-converter',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms',
  '/disclaimer',
  '/copyright-policy',
]);

const PAGE_META: Record<PageRoute, { title: string; description: string }> = {
  '/': {
    title: 'Leo Media Tools – Online Video, Audio & File Converter',
    description:
      'Fast, simple and secure online media tools to process, convert, and manage video and audio files. Powered by Leo Lan AI.',
  },
  '/video-tools': {
    title: 'Video Tools & URL Analyzer – Leo Media Tools',
    description:
      'Analyze authorized direct video URLs, inspect resolution and bitrate, preview thumbnails, and download in permitted formats.',
  },
  '/audio-tools': {
    title: 'Audio Tools & MP3/WAV Converter – Leo Media Tools',
    description:
      'Convert uploaded audio files or authorized direct media URLs to MP3, WAV, AAC, and OGG with selectable bitrate.',
  },
  '/file-converter': {
    title: 'Online File Converter (MP4, WebM, MP3, WAV) – Leo Media Tools',
    description:
      'Drag-and-drop video and audio file converter supporting MP4, WebM, MOV, MP3, WAV, AAC, and OGG with automatic temporary deletion.',
  },
  '/about': {
    title: 'About Us – Leo Media Tools by Leo Lan AI',
    description:
      'Learn about Leo Media Tools, a modern media utility platform developed under Leo Lan AI for simple, accessible, and secure media processing.',
  },
  '/contact': {
    title: 'Contact Us – Leo Media Tools',
    description:
      'Contact the Leo Lan AI support and compliance team regarding Leo Media Tools features, formats, or copyright inquiries.',
  },
  '/privacy-policy': {
    title: 'Privacy Policy – Leo Media Tools',
    description: 'Read how Leo Media Tools handles temporary files, automatic 15-minute deletion, and user privacy.',
  },
  '/terms': {
    title: 'Terms and Conditions – Leo Media Tools',
    description: 'Review acceptable use, authorized media rules, and service terms for Leo Media Tools.',
  },
  '/disclaimer': {
    title: 'Disclaimer – Leo Media Tools',
    description: 'Platform disclaimer for Leo Media Tools and user responsibilities for authorized media processing.',
  },
  '/copyright-policy': {
    title: 'Copyright Policy – Leo Media Tools',
    description: 'Copyright compliance, DRM non-circumvention standards, and notice procedures for Leo Media Tools.',
  },
};

function parseRouteFromLocation(): PageRoute {
  const path = window.location.pathname as PageRoute;
  return VALID_ROUTES.has(path) ? path : '/';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => parseRouteFromLocation());
  const [prefillUrl, setPrefillUrl] = useState<string>('');
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    fetch('/api/capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setCapabilities(data as ServerCapabilities);
      })
      .catch(() => {
        // Ignore
      });
  }, []);

  useEffect(() => {
    const meta = PAGE_META[route];
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute('content', meta.description);
    }
  }, [route]);

  const handleNavigate = (nextRoute: PageRoute, nextPrefillUrl?: string) => {
    setPrefillUrl(nextPrefillUrl || '');
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showSidebarAd = route === '/video-tools' || route === '/audio-tools' || route === '/file-converter';

  return (
    <Layout currentRoute={route} onNavigate={handleNavigate} showSidebarAd={showSidebarAd}>
      {route === '/' && <HomePage onNavigate={handleNavigate} />}
      {route === '/video-tools' && <VideoToolsPage initialUrl={prefillUrl} capabilities={capabilities} />}
      {route === '/audio-tools' && <AudioToolsPage initialUrl={prefillUrl} capabilities={capabilities} />}
      {route === '/file-converter' && <FileConverterPage capabilities={capabilities} />}
      {route === '/about' && <AboutPage onNavigate={handleNavigate} />}
      {route === '/contact' && <ContactPage />}
      {(route === '/privacy-policy' ||
        route === '/terms' ||
        route === '/disclaimer' ||
        route === '/copyright-policy') && <LegalPage route={route} onNavigate={handleNavigate} />}
    </Layout>
  );
}
