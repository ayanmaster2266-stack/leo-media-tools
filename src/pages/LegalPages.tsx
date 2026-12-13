import type { PageRoute } from '../types/media';

interface LegalPageProps {
  route: '/privacy-policy' | '/terms' | '/disclaimer' | '/copyright-policy';
  onNavigate: (route: PageRoute) => void;
}

interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: Array<{ heading: string; body: string }>;
}

const LEGAL_DOCS: Record<LegalPageProps['route'], LegalDoc> = {
  '/privacy-policy': {
    title: 'Privacy Policy',
    updated: 'Effective December 2026',
    intro:
      'Leo Media Tools, operated by Leo Lan AI, respects your privacy and minimizes data retention by design. This policy explains how media files, technical request logs, and advertising technologies are handled on our platform.',
    sections: [
      {
        heading: '1. Temporary File Processing & Automatic Deletion',
        body: 'Files uploaded for conversion or inspection are written to isolated temporary server storage solely to execute your requested operation. Source uploaded files are deleted immediately once processing finishes or fails. Converted output files remain available only for a maximum of 15 minutes before automatic server deletion, and you may trigger immediate deletion manually at any time.',
      },
      {
        heading: '2. Information We Do Not Collect',
        body: 'We do not sell personal data, build permanent media archives of user uploads, or inspect user files for advertising targeting. Account registration is not required to use the core conversion tools.',
      },
      {
        heading: '3. Security & Rate-Limiting Telemetry',
        body: 'To protect service availability and prevent abuse, our servers process standard HTTP request metadata (such as IP-based rate-limit counters and request timestamps) transiently in memory.',
      },
      {
        heading: '4. Advertising & Cookies (Google AdSense Readiness)',
        body: 'When Google AdSense is enabled on approved domains, third-party vendors including Google may use cookies to serve ads based on prior visits. Users may manage personalized advertising preferences through Google Ads Settings or browser cookie controls.',
      },
    ],
  },
  '/terms': {
    title: 'Terms and Conditions',
    updated: 'Effective December 2026',
    intro:
      'By accessing or using Leo Media Tools (a platform developed under Leo Lan AI), you agree to comply with these Terms and Conditions and all applicable laws.',
    sections: [
      {
        heading: '1. Authorized Use Only',
        body: 'You represent and warrant that you own all rights to, or have obtained valid legal permission from the rights holder for, every file or direct media URL submitted to Leo Media Tools. You must not use the service to infringe intellectual property rights or violate third-party platform terms.',
      },
      {
        heading: '2. Prohibition on Bypassing Access Controls',
        body: 'You may not attempt to use Leo Media Tools to circumvent Digital Rights Management (DRM), encryption, paywalls, authentication gates, or platform download restrictions.',
      },
      {
        heading: '3. Service Limits & Availability',
        body: 'Uploads are capped at 100 MB and remote direct media URLs at 150 MB, subject to per-user rate limits. Leo Lan AI reserves the right to restrict abusive traffic, modify supported formats, or suspend processing during maintenance.',
      },
      {
        heading: '4. Limitation of Liability',
        body: 'The service is provided on an "as-is" and "as-available" basis without warranties of uninterrupted availability. Because temporary files are deleted automatically, always retain your original source backups.',
      },
    ],
  },
  '/disclaimer': {
    title: 'Disclaimer',
    updated: 'Effective December 2026',
    intro:
      'Leo Media Tools is an online technical media utility provided by Leo Lan AI for lawful file format conversion, metadata inspection, and authorized media management.',
    sections: [
      {
        heading: '1. No Hosting of Third-Party Media',
        body: 'Leo Media Tools does not host, index, distribute, or maintain a searchable library of third-party video or audio content. All processing occurs transiently at the explicit direction of the user.',
      },
      {
        heading: '2. User Responsibility for Content & URLs',
        body: 'Users bear sole responsibility for verifying that any uploaded file or direct URL they process is lawful to copy, convert, or download in their jurisdiction.',
      },
      {
        heading: '3. External Websites & Advertisements',
        body: 'Any advertisements displayed in designated advertising containers are served independently and do not constitute an endorsement by Leo Lan AI. Never confuse third-party advertising with platform download controls.',
      },
    ],
  },
  '/copyright-policy': {
    title: 'Copyright Policy',
    updated: 'Effective December 2026',
    intro:
      'Leo Lan AI respects the intellectual property rights of creators, publishers, and rights holders. Leo Media Tools enforces strict technical and policy safeguards against unauthorized copying.',
    sections: [
      {
        heading: '1. Strict Anti-Circumvention Standards',
        body: 'Leo Media Tools never bypasses DRM, encrypted streaming manifests, or platform access restrictions. Requests targeting restricted streaming platforms or protected streams are automatically rejected.',
      },
      {
        heading: '2. Ephemeral Processing Without Retention',
        body: 'Because Leo Media Tools does not permanently store or redistribute user-processed media files, no public archive or link directory exists on our servers.',
      },
      {
        heading: '3. Submitting a Copyright Inquiry or Takedown Notice',
        body: 'If you believe your copyrighted work is being misused in connection with our service, please contact our compliance desk via the Contact Us page or email support@leolan.ai with identification of the copyrighted work, relevant technical details, and a statement of good-faith belief.',
      },
    ],
  },
};

export function LegalPage({ route, onNavigate }: LegalPageProps) {
  const doc = LEGAL_DOCS[route];

  return (
    <article className="max-w-3xl mx-auto rounded-2xl border border-slate-800/80 bg-[#0D1322] p-7 sm:p-10 space-y-8">
      <header className="space-y-2 pb-6 border-b border-slate-800/80">
        <p className="text-xs font-medium text-blue-400">Leo Media Tools · {doc.updated}</p>
        <h1 className="text-3xl font-bold tracking-tight text-white">{doc.title}</h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed pt-1">{doc.intro}</p>
      </header>

      <div className="space-y-6">
        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="text-base font-semibold text-white">{section.heading}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{section.body}</p>
          </section>
        ))}
      </div>

      <footer className="pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <span>Powered by Leo Lan AI.</span>
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className="text-blue-400 hover:text-blue-300 underline underline-offset-4 cursor-pointer"
        >
          Contact Compliance Team
        </button>
      </footer>
    </article>
  );
}
