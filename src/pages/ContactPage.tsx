import React, { useState } from 'react';
import { Check, Loader2, Mail, MapPin } from 'lucide-react';
import { SITE_INFO } from '../data/siteData';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

interface ContactPageProps {
  onSubmitContact: (entry: Omit<ContactSubmission, 'id' | 'createdAt'>) => Promise<void>;
}

export function ContactPage({ onSubmitContact }: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'relay' | 'mailto'>('relay');

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const trimmedMessage = message.trim();

  const mailtoHref = `mailto:${SITE_INFO.email}?subject=${encodeURIComponent(
    `Swing Haven message from ${trimmedName || 'visitor'}`
  )}&body=${encodeURIComponent(
    `Name: ${trimmedName}\nReply-to: ${trimmedEmail}\n\n${trimmedMessage}`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!trimmedMessage) {
      setError('Please enter a message.');
      return;
    }

    setError('');
    setIsSending(true);

    try {
      await onSubmitContact({
        name: trimmedName.slice(0, 120),
        email: trimmedEmail.slice(0, 160),
        message: trimmedMessage.slice(0, 3000),
      });
    } catch {
      setIsSending(false);
      setError('Could not save your message right now. Please try emailing Kyle directly below.');
      return;
    }

    let delivered = false;
    try {
      const response = await fetch(`https://formsubmit.co/ajax/${SITE_INFO.email}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          _replyto: trimmedEmail,
          _subject: `Swing Haven message from ${trimmedName}`,
          _captcha: 'false',
          _template: 'table',
          message: trimmedMessage,
        }),
        signal: AbortSignal.timeout(7000),
      });

      if (response.ok) {
        const result = (await response.json().catch(() => null)) as { success?: string | boolean } | null;
        if (result?.success === true || result?.success === 'true') {
          delivered = true;
        }
      }
    } catch {
      delivered = false;
    }

    const mode = delivered ? 'relay' : 'mailto';
    trackInteraction('contact_submit', { delivery_mode: mode });
    setDeliveryMode(mode);
    setIsSending(false);
    setSent(true);
  };

  return (
    <div>
      <PageIntro
        eyebrow="Contact"
        title="Get in touch"
        description="Questions about a dance, lessons or the club? Send a note directly to kyle@swinghavendanceclub.com."
      />

      <section className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          {/* Send a message */}
          <div className="lg:col-span-7 deco-frame deco-sunburst-panel p-7 sm:p-9">
            {sent ? (
              <div className="space-y-4 py-4">
                <div className="w-11 h-11 flex items-center justify-center deco-gold-gradient">
                  <Check className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Message ready for {SITE_INFO.email}
                </h2>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  {deliveryMode === 'relay' ? (
                    <>
                      Thanks for reaching out, {trimmedName}. Your message has been sent to{' '}
                      <span className="font-medium text-[#F3DE9D]">{SITE_INFO.email}</span> and we&apos;ll
                      reply to <span className="font-medium text-[#F5EEDB]">{trimmedEmail}</span> soon.
                    </>
                  ) : (
                    <>
                      Thanks for reaching out, {trimmedName}. Your message is saved — click below
                      to send it directly to{' '}
                      <span className="font-medium text-[#F3DE9D]">{SITE_INFO.email}</span> from your
                      email app.
                    </>
                  )}
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href={mailtoHref}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    Send via email app
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setName('');
                      setEmail('');
                      setMessage('');
                      setSent(false);
                    }}
                    className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
                  >
                    Send another message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
                    Send a message
                  </h2>
                  <DecoDivider />
                  <p className="mt-2 text-xs text-[#C8BCA2]">
                    Delivered to <span className="text-[#F3DE9D] font-medium">{SITE_INFO.email}</span>
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="text-xs font-medium text-[#F5A8A3]" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSending}
                  className="inline-flex items-center gap-2 px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {isSending ? 'Sending...' : 'Send message'}
                </button>
              </form>
            )}
          </div>

          {/* Direct Email, Location & Social */}
          <div className="lg:col-span-5 space-y-6">
            <div className="deco-frame deco-sunburst-panel p-7 space-y-3">
              <div className="flex items-center gap-2 text-[#F3DE9D]">
                <Mail className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                <p className="text-xs font-semibold uppercase tracking-[0.18em]">Direct email</p>
              </div>
              <h3 className="font-display text-2xl font-semibold text-[#F5EEDB]">
                Email Kyle directly
              </h3>
              <p className="text-sm text-[#C8BCA2] leading-relaxed">
                Prefer your own email app? Write to us anytime:
              </p>
              <a
                href={`mailto:${SITE_INFO.email}`}
                onClick={() => trackInteraction('contact_email_click', { inquiry_type: 'general_contact' })}
                className="inline-block font-mono text-sm text-[#F3DE9D] underline underline-offset-4 decoration-[#D4AF37]/60 hover:text-[#FAF0CA] break-all"
              >
                {SITE_INFO.email}
              </a>
            </div>

            <div className="deco-frame deco-sunburst-panel p-7 space-y-3">
              <div className="flex items-center gap-2 text-[#F3DE9D]">
                <MapPin className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                <p className="text-xs font-semibold uppercase tracking-[0.18em]">Location</p>
              </div>
              <h3 className="font-display text-2xl font-semibold text-[#F5EEDB]">
                Where we dance
              </h3>
              <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                Anderson, Indiana. Each event listing shows the exact venue and address.
              </p>
            </div>

            <div className="deco-frame deco-sunburst-panel p-7 space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#F5EEDB]">
                Message us on social
              </h3>
              <p className="text-sm sm:text-base text-[#C8BCA2]">
                You can also reach Swing Haven on Facebook or Instagram.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={SITE_INFO.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackInteraction('social_link_click', {
                      platform: 'facebook',
                      location: 'contact_page',
                    })
                  }
                  className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors"
                >
                  Facebook
                </a>
                <a
                  href={SITE_INFO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackInteraction('social_link_click', {
                      platform: 'instagram',
                      location: 'contact_page',
                    })
                  }
                  className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
                >
                  Instagram
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
