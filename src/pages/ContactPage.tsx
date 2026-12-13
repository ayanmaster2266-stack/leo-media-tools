import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Send } from 'lucide-react';
import { fetchJson } from '../utils/api';

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Support');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmation, setConfirmation] = useState<{ referenceId: string; topic: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setConfirmation(null);

    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (message.trim().length < 10) {
      setErrorMsg('Please provide a message of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetchJson<{ referenceId: string; topic: string }>('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          topic,
          message: message.trim(),
        }),
      });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Could not send your message.');
        return;
      }
      setConfirmation({ referenceId: res.data.referenceId, topic: res.data.topic });
      setName('');
      setEmail('');
      setMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-5 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-blue-400">Leo Lan AI Support</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">Contact Us</h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Questions about Leo Media Tools, format support, copyright notices, or partnership inquiries? Send a message directly to the Leo Lan AI team.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-4 text-sm">
          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-white">Support &amp; Compliance Desk</p>
              <p className="text-slate-400 mt-0.5">support@leolan.ai</p>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-400 leading-relaxed">
            For copyright or takedown requests, please include the exact URL, proof of ownership, and your contact details so our compliance team can respond promptly.
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 sm:p-8">
        {confirmation ? (
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-white">Message Received</h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Thank you for contacting Leo Media Tools. Your inquiry under <strong className="text-white">{confirmation.topic}</strong> has been logged.
                </p>
                <p className="text-xs text-slate-400 font-mono tabular-nums pt-1">
                  Reference ID: {confirmation.referenceId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmation(null)}
              className="px-4 py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-topic" className="block text-xs font-medium text-slate-300">
                Inquiry Topic
              </label>
              <select
                id="contact-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="General Support">General Support</option>
                <option value="Format & Technical Inquiry">Format &amp; Technical Inquiry</option>
                <option value="Copyright / DMCA Notice">Copyright / DMCA Notice</option>
                <option value="Advertising & Partnerships">Advertising &amp; Partnerships</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-message" className="block text-xs font-medium text-slate-300">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how we can assist you..."
                className="w-full p-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-xl border border-red-500/35 bg-red-950/25 p-3.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-200">{errorMsg}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{submitting ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
