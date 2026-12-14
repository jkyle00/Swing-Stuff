import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { VOLUNTEER_ROLES } from '../data/siteData';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

export interface VolunteerSubmission {
  id: string;
  name: string;
  email: string;
  phone: string;
  roles: string[];
  notes: string;
  createdAt: string;
}

interface VolunteersPageProps {
  onSubmitVolunteer: (entry: Omit<VolunteerSubmission, 'id' | 'createdAt'>) => Promise<void>;
}

export function VolunteersPage({ onSubmitVolunteer }: VolunteersPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (selectedRoles.length === 0) {
      setError('Please select at least one way you would like to help.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onSubmitVolunteer({
        name: name.trim().slice(0, 120),
        email: email.trim().slice(0, 160),
        phone: phone.trim().slice(0, 40),
        roles: selectedRoles.slice(0, 6),
        notes: notes.trim().slice(0, 1500),
      });
      trackInteraction('volunteer_signup', {
        role_count: Math.min(selectedRoles.length, 6),
      });
      setSubmitted(true);
    } catch {
      setError('Could not save your volunteer sign-up right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <PageIntro
        eyebrow="Volunteer"
        title="Help keep Anderson dancing"
        description="Swing Haven runs on volunteers. Whether you can give ten minutes at the door or want to help every month, there's a spot for you."
      />

      <section className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          {/* Ways to Help */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h2 className="font-display text-3xl font-semibold deco-gold-text">
                Ways to help
              </h2>
              <DecoDivider />
            </div>

            <ul className="divide-y divide-[#D4AF37]/25 border border-[#D4AF37]/35 bg-[#15120D]">
              {VOLUNTEER_ROLES.map((role, idx) => (
                <li
                  key={role}
                  className="px-5 py-4 flex items-center gap-4 text-sm sm:text-base text-[#F5EEDB]"
                >
                  <span className="font-display font-semibold text-[#F3DE9D] tabular-nums">
                    0{idx + 1}.
                  </span>
                  <span>{role}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Volunteer Sign-Up Form */}
          <div className="lg:col-span-7 deco-frame deco-sunburst-panel p-7 sm:p-9">
            {submitted ? (
              <div className="space-y-4 py-4">
                <div className="w-11 h-11 flex items-center justify-center deco-gold-gradient">
                  <Check className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Thank you for volunteering, {name}!
                </h2>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  We&apos;ve recorded your volunteer sign-up for{' '}
                  <span className="font-medium text-[#F5EEDB]">
                    {selectedRoles.join(', ')}
                  </span>{' '}
                  and will reach out to <span className="font-medium text-[#F5EEDB]">{email}</span>{' '}
                  before the next dance.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setName('');
                    setEmail('');
                    setPhone('');
                    setSelectedRoles([]);
                    setNotes('');
                    setSubmitted(false);
                  }}
                  className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer"
                >
                  Submit another response
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
                  Sign up to volunteer
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="vol-name"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                    >
                      Name
                    </label>
                    <input
                      id="vol-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="vol-email"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                    >
                      Email
                    </label>
                    <input
                      id="vol-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vol-phone"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="vol-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 123-4567"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461] focus:border-[#F3DE9D] focus:outline-none"
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-2.5">
                    I&apos;d like to help with
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {VOLUNTEER_ROLES.map((role) => (
                      <label
                        key={role}
                        className="flex items-center gap-2.5 p-2.5 border border-[#D4AF37]/30 bg-[#0B0A08]/80 text-sm text-[#F5EEDB] cursor-pointer hover:border-[#F3DE9D]"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRoles.includes(role)}
                          onChange={() => toggleRole(role)}
                          className="w-4 h-4 accent-[#D4AF37]"
                        />
                        <span>{role}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vol-notes"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1.5"
                  >
                    Anything else? (optional)
                  </label>
                  <textarea
                    id="vol-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Availability, past experience, or questions..."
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
                  className="w-full sm:w-auto px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Sending...' : 'Send my sign-up'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
