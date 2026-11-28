'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Logo } from '@/components/brand/logo'

/**
 * Shared header for every public page (home, /tools/*, /privacy, /terms,
 * /contact, /about, /features, /faq).
 *
 * Every menu item links to a real page. Desktop dropdowns open on hover and
 * keyboard focus; the mobile panel uses native <details> accordions.
 *
 * `text-white` is written as `text-[#fff]` because globals.css has a legacy
 * `.text-white{color:var(--ink)!important}` rule that would turn it dark.
 */

type Item = { label: string; href: string; note?: string }
type Group = { label: string; items: Item[]; footer?: Item }

const GROUPS: Group[] = [
  {
    label: 'Product',
    items: [
      { label: 'WhatsApp Broadcast Campaigns', href: '/features/whatsapp-broadcast-campaigns' },
      { label: 'Chatbot & Automation', href: '/features/chatbot-automation' },
      { label: 'Multi-Agent Live Chat', href: '/features/multi-agent-live-chat' },
      { label: 'CRM & Contact Management', href: '/features/crm-contact-management' },
      { label: 'Template Message Manager', href: '/features/template-message-manager' },
      { label: 'Product Catalogue for AI Agent', href: '/features/catalog-commerce' },
      { label: 'Analytics & Reporting', href: '/features/analytics-reporting' },
      { label: 'API & Integrations', href: '/features/api-integrations' },
      { label: 'WhatsApp Business API', href: '/whatsapp-business-api' },
      { label: 'Pricing', href: '/pricing' },
    ],
    footer: { label: 'All features', href: '/features' },
  },
  {
    label: 'Industries',
    items: [
      { label: 'E-commerce & D2C', href: '/industries/ecommerce-d2c' },
      { label: 'Healthcare', href: '/industries/healthcare' },
      { label: 'Education', href: '/industries/education' },
      { label: 'Real Estate', href: '/industries/real-estate' },
    ],
  },
  {
    label: 'Free tools',
    items: [
      { label: 'WhatsApp Link Generator', href: '/tools/whatsapp-link-generator' },
      { label: 'WhatsApp QR Code', href: '/tools/whatsapp-qr-code' },
      { label: 'Chat Widget', href: '/tools/whatsapp-chat-widget' },
      { label: 'Template Generator', href: '/tools/whatsapp-template-generator' },
      { label: 'ROI Calculator', href: '/tools/whatsapp-roi-calculator' },
      { label: 'Text Formatter', href: '/tools/whatsapp-text-formatter' },
      { label: 'Catalog Builder', href: '/tools/whatsapp-catalog-builder' },
      { label: 'AI Chatbot Widget', href: '/tools/ai-chatbot-widget' },
    ],
    footer: { label: 'All free tools', href: '/tools' },
  },
  {
    label: 'Resources',
    items: [
      { label: 'Blog', href: '/blog', note: 'Guides on WhatsApp marketing' },
      { label: 'FAQ', href: '/faq', note: 'Answers about PerfChat' },
      { label: 'Contact', href: '/contact', note: 'Talk to our team' },
    ],
  },
  {
    label: 'Company',
    items: [
      { label: 'About us', href: '/about' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Disclaimer', href: '/disclaimer' },
      { label: 'Data deletion', href: '/data-deletion' },
      { label: 'PerformanceMktg agency', href: 'https://www.performancemktg.net' },
    ],
  },
]

const chevron = (
  <svg className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#1B6B4A] group-focus-within:text-[#1B6B4A] transition-transform group-hover:rotate-180 group-focus-within:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
  </svg>
)

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const close = () => setMobileOpen(false)

  return (
    <header
      className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-100"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* Utility bar */}
      <div className="hidden sm:block w-full border-b border-gray-200 bg-[#f4f9fc] text-gray-700 text-sm font-medium">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-end h-10 gap-6">
          <a className="inline-flex items-center gap-2 text-gray-800 hover:text-[#1B6B4A] transition-colors" href="https://wa.me/918707879485">
            <svg className="w-4 h-4 text-gray-800" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-medium text-gray-800">+91 87078 79485</span>
          </a>
          <a className="inline-flex items-center gap-2 text-gray-800 hover:text-[#1B6B4A] transition-colors" href="mailto:admin@performancemktg.net">
            <svg className="w-4 h-4 text-gray-800" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-medium text-gray-800">admin@performancemktg.net</span>
          </a>
          <Link className="inline-flex items-center gap-2 text-[#fff] px-5 h-full font-semibold transition-colors bg-[#1B6B4A] hover:bg-[#14523A]" href="/contact">
            <span className="font-bold tracking-tight">Request a Call</span>
            <span className="text-sm font-bold" aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

      {/* Main nav */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Link aria-label="PerfChat Home" className="flex items-center focus:outline-none" href="/">
            <Logo size={44} priority />
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center space-x-2 text-sm font-medium text-gray-700">
            {GROUPS.map((g) => (
              <div key={g.label} className="relative group">
                <button
                  type="button"
                  className="flex items-center gap-1 px-3 py-2 hover:text-[#1B6B4A] text-gray-800 font-medium text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B4A] rounded"
                  aria-haspopup="true"
                >
                  {g.label}
                  {chevron}
                </button>
                <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full pt-2 z-50">
                  <ul className="min-w-[260px] rounded-xl border border-gray-100 bg-white shadow-xl py-2">
                    {g.items.map((it) => (
                      <li key={it.href}>
                        <Link
                          href={it.href}
                          className="block px-4 py-2.5 hover:bg-[#f1faf5] focus:bg-[#f1faf5] focus:outline-none"
                        >
                          <span className="block text-sm font-semibold text-gray-900">{it.label}</span>
                          {it.note && <span className="block text-xs text-gray-500 mt-0.5">{it.note}</span>}
                        </Link>
                      </li>
                    ))}
                    {g.footer && (
                      <li className="border-t border-gray-100 mt-1 pt-1">
                        <Link href={g.footer.href} className="block px-4 py-2.5 text-sm font-semibold text-[#1B6B4A] hover:bg-[#f1faf5]">
                          {g.footer.label} →
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            ))}
            <Link className="px-3 py-2 hover:text-[#1B6B4A] text-gray-800 font-medium transition-colors text-base" href="/contact">Contact</Link>
          </nav>
        </div>

        <div className="flex items-center space-x-3">
          <Link className="text-sm font-semibold text-gray-700 hover:text-emerald-600 px-3 py-2 transition-colors" href="/login">
            Login
          </Link>
          <Link
            className="hidden sm:inline-flex items-center justify-center bg-[#1B6B4A] hover:bg-[#14523A] text-[#fff] text-sm font-medium px-5 py-2.5 rounded-lg shadow-sm hover:shadow transition-all duration-150"
            href="/signup"
          >
            Get started
          </Link>
          <button
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label="Toggle Navigation"
            className="md:hidden p-2 text-gray-600 hover:text-gray-900 focus:outline-none"
            onClick={() => setMobileOpen((v) => !v)}
            type="button"
          >
            {mobileOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M4 12h16m-7 6h7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-nav" className="md:hidden border-t border-gray-100 bg-white px-4 sm:px-6 py-4 max-h-[calc(100vh-5rem)] overflow-y-auto">
          {GROUPS.map((g) => (
            <details key={g.label} className="border-b border-gray-100">
              <summary className="flex items-center justify-between cursor-pointer list-none px-2 py-3 text-gray-900 font-semibold text-base">
                {g.label}
                <span aria-hidden="true" className="text-gray-400">+</span>
              </summary>
              <ul className="pb-3">
                {g.items.map((it) => (
                  <li key={it.href}>
                    <Link className="block px-4 py-2 text-gray-700 hover:text-[#1B6B4A] text-sm" href={it.href} onClick={close}>
                      {it.label}
                    </Link>
                  </li>
                ))}
                {g.footer && (
                  <li>
                    <Link className="block px-4 py-2 text-[#1B6B4A] font-semibold text-sm" href={g.footer.href} onClick={close}>
                      {g.footer.label} →
                    </Link>
                  </li>
                )}
              </ul>
            </details>
          ))}
          <Link className="block px-2 py-3 text-gray-900 font-semibold text-base border-b border-gray-100" href="/contact" onClick={close}>
            Contact
          </Link>
          <div className="pt-4 flex flex-col gap-2">
            <Link className="text-center text-sm font-semibold text-gray-700 px-3 py-2.5 rounded-lg border border-gray-200" href="/login" onClick={close}>
              Login
            </Link>
            <Link className="text-center bg-[#1B6B4A] hover:bg-[#14523A] text-[#fff] text-sm font-medium px-5 py-2.5 rounded-lg shadow-sm" href="/signup" onClick={close}>
              Get started
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
