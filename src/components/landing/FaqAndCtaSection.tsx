import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { HOMEPAGE_FAQS } from './homepage-data';
import { MagicalBookCta } from './MagicalBookCta';

interface FaqAndCtaSectionProps {
  isAuthenticated: boolean;
  onPrimaryCta: () => void;
}

export function FaqAndCtaSection({
  isAuthenticated,
  onPrimaryCta,
}: FaqAndCtaSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [openFaqId, setOpenFaqId] = useState<string | null>(HOMEPAGE_FAQS[0].id);

  const toggleFaq = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq-cta"
      className="bg-gradient-to-b from-[#FAF6EE] via-[#F7F0E4] to-[#F3E9D8] dark:from-[#151E2E] dark:to-[#111927] py-18 sm:py-24 border-t border-[#D8B995]/35 dark:border-slate-800/70"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-18 sm:space-y-24">
        {/* Asymmetric Editorial FAQ Block (4:8 Split) */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
        >
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
              Tanya Jawab
            </p>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] text-[#263B35] dark:text-[#F5EBDD]">
              Hal yang Sering Ditanyakan
            </h2>
            <p className="text-sm sm:text-base text-[#56473B] dark:text-slate-300 leading-relaxed">
              Jawaban singkat sebelum kamu mulai.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#D8B995]/55 dark:divide-slate-800 border-y border-[#D8B995]/55 dark:border-slate-800">
            {HOMEPAGE_FAQS.map((item) => {
              const isOpen = openFaqId === item.id;
              const panelId = `faq-panel-${item.id}`;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    data-testid={`faq-trigger-${item.id}`}
                    onClick={() => toggleFaq(item.id)}
                    className="w-full py-5 px-1 sm:px-2 text-left flex items-center justify-between gap-4 hover:text-[#5D7A5F] dark:hover:text-[#20B8A6] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-lg"
                  >
                    <span className="text-sm sm:text-base font-bold text-[#263B35] dark:text-[#F5EBDD] leading-snug">
                      {item.question}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-5 h-5 text-[#78977A] dark:text-[#20B8A6] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    data-open={isOpen ? 'true' : 'false'}
                    className="hp-accordion-grid"
                  >
                    <div className="hp-accordion-inner">
                      <p className="px-1 sm:px-2 pb-5 text-sm text-[#56473B] dark:text-slate-300 leading-relaxed max-w-[62ch]">
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Rara's Magical Book — Interactive Cinematic Final CTA */}
        <MagicalBookCta
          isAuthenticated={isAuthenticated}
          onPrimaryCta={onPrimaryCta}
        />
      </div>
    </section>
  );
}
