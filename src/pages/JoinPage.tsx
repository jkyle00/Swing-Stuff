import React, { useState } from 'react';
import { Check, Mail } from 'lucide-react';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

export interface EmailSubscriber {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  createdAt: string;
}

interface JoinPageProps {
  onJoinList: (entry: Omit<EmailSubscriber, 'id' | 'createdAt'>) => Promise<void>;
}

export function JoinPage({ onJoinList }: JoinPageProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!firstName.trim() || !lastName.trim()) {
      setError('Please enter your first and last name.');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onJoinList({
        firstName: firstName.trim().slice(0, 80),
        lastName: lastName.trim().slice(0, 80),
        email: email.trim().slice(0, 160),
        phone: phone.trim().slice(0, 40),
      });
      trackInteraction('email_list_signup');
      setJoined(true);
    } catch {
      setError('Could not save your sign-up right now. Please try again in a moment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <PageIntro
        eyebrow="Email list"
        title="Never miss a dance."
        description="Join the Swing Haven email list and we'll let you know what's happening on the dance floor in Anderson, Indiana."
      />

      <section className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          {/* Benefits */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h2 className="font-display text-3xl font-semibold deco-gold-text">
                What we send
              </h2>
              <DecoDivider />
            </div>

            <ul className="space-y-4 deco-frame bg-[#15120D] p-7 sm:p-8">
              {[
                'Hear about every new dance as soon as it’s announced',
                'Find out when lessons are coming up',
                'Get the word on special events',
              ].map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 text-sm sm:text-base text-[#F5EEDB]">
                  <Check className="w-4 h-4 text-[#D4AF37] shrink-0 mt-1" aria-hidden="true" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sign up Form */}
          <div className="lg:col-span-7 deco-frame deco-sunburst-panel p-7 sm:p-9">
            {joined ? (
              <div className="space-y-4 py-4">
                <div className="w-11 h-11 flex items-center justify-center deco-gold-gradient">
                  <Check className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  You&apos;re on the list, {firstName}!
                </h2>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  We&apos;ll send upcoming Swing Haven dances and lesson announcements to{' '}
                  <span className="font-medium text-[#F5EEDB]">{email}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFirstName('');
                    setLastName('');
                    setEmail('');
                    setPhone('');
                    setJoined(false);
                  }}
                  className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer"
                >
                  Add another email
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
                    Sign up
                  </h2>
                  <p className="text-sm text-[#C8BCA2]">
                    Your name and email are all we need.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="join-first"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                    >
                      First name
                    </label>
                    <input
                      id="join-first"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="join-last"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                    >
                      Last name
                    </label>
                    <input
                      id="join-last"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="join-email"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="join-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="join-phone"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="join-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 123-4567"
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
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  {isSubmitting ? 'Joining...' : 'Join the email list'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
