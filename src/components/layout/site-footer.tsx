import type { CSSProperties } from 'react'
import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { LEGAL } from '@/lib/brand'

/**
 * globals.css sets `h1,h2,h3,h4 { color; font-family; letter-spacing }`
 * outside any `@layer`, which beats any Tailwind utility class, so column
 * headings set those properties inline.
 *
 * Meta App Review note: this footer deliberately contains NO partner
 * badges, review ratings or compliance seals. Only claims that are true
 * and documented belong here. Every link goes to a real page.
 */
const H3_STYLE: CSSProperties = {
  color: '#fff',
  fontFamily: "'Inter', sans-serif",
  letterSpacing: '0.025em',
}

const LINK = 'hover:text-[#fff] transition-colors duration-150'

export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer
      className="relative w-full bg-[#1c1c1c] text-neutral-300 pt-10 pb-6 border-t border-neutral-800"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-y-10 gap-x-8 text-[13px] pt-2 pb-12">
          {/* Brand + business identity */}
          <div className="lg:col-span-3 pr-0 lg:pr-6">
            <div className="mb-4">
              <Link aria-label="PerfChat Home" className="inline-block" href="/">
                <Logo size={44} onDark />
                <p className="text-[9px] tracking-[0.22em] text-neutral-300 uppercase font-medium mt-[-2px]">
                  WhatsApp Marketing &amp; Automation
                </p>
              </Link>
            </div>

            <p className="text-neutral-400 leading-relaxed text-[13px] mb-6 max-w-sm">
              PerfChat is a WhatsApp CRM and marketing platform built on the WhatsApp Business Platform. Manage
              conversations, send broadcasts to opted-in contacts and automate follow-ups from one dashboard.
            </p>

            <address className="not-italic text-neutral-400 leading-relaxed text-[13px] space-y-1">
              <p className="text-neutral-200 font-semibold">{LEGAL.entityName}</p>
              {LEGAL.addressLines.map((l) => (
                <p key={l}>{l}</p>
              ))}
              <p>
                <a className={LINK} href="tel:+918707879485">+91 87078 79485</a>
                {' · '}
                <a className={LINK} href="mailto:admin@performancemktg.net">admin@performancemktg.net</a>
              </p>
              <p>Udyam Reg. No. {LEGAL.udyam}</p>
            </address>
          </div>

          {/* Our services */}
          <div className="lg:col-span-3 space-y-2">
            <h3 className="text-sm font-semibold mb-3" style={H3_STYLE}>Our Services</h3>
            <ul className="space-y-2 text-neutral-400">
              <li><Link className={LINK} href="/features/whatsapp-broadcast-campaigns">WhatsApp Broadcast Campaigns</Link></li>
              <li><Link className={LINK} href="/features/chatbot-automation">Chatbot &amp; Automation</Link></li>
              <li><Link className={LINK} href="/features/multi-agent-live-chat">Multi-Agent Live Chat</Link></li>
              <li><Link className={LINK} href="/features/crm-contact-management">CRM &amp; Contact Management</Link></li>
              <li><Link className={LINK} href="/features/template-message-manager">Template Message Manager</Link></li>
              <li><Link className={LINK} href="/features/catalog-commerce">Product Catalogue for AI Agent</Link></li>
              <li><Link className={LINK} href="/features/analytics-reporting">Analytics &amp; Reporting</Link></li>
              <li><Link className={LINK} href="/features/api-integrations">API &amp; Integrations</Link></li>
            </ul>
          </div>

          {/* Industries */}
          <div className="lg:col-span-2 space-y-2">
            <h3 className="text-sm font-semibold mb-3" style={H3_STYLE}>Industries</h3>
            <ul className="space-y-2 text-neutral-400">
              <li><Link className={LINK} href="/industries/ecommerce-d2c">E-commerce &amp; D2C</Link></li>
              <li><Link className={LINK} href="/industries/healthcare">Healthcare</Link></li>
              <li><Link className={LINK} href="/industries/education">Education</Link></li>
              <li><Link className={LINK} href="/industries/real-estate">Real Estate</Link></li>
            </ul>
            <h3 className="text-sm font-semibold pt-4 mb-3" style={H3_STYLE}>Product</h3>
            <ul className="space-y-2 text-neutral-400">
              <li><Link className={LINK} href="/features">All features</Link></li>
              <li><Link className={LINK} href="/pricing">Pricing</Link></li>
              <li><Link className={LINK} href="/whatsapp-business-api">WhatsApp Business API</Link></li>
              <li><Link className={LINK} href="/signup">Create account</Link></li>
              <li><Link className={LINK} href="/login">Log in</Link></li>
            </ul>
          </div>

          {/* Free tools */}
          <div className="lg:col-span-2 space-y-2">
            <h3 className="text-sm font-semibold mb-3" style={H3_STYLE}>Free tools</h3>
            <ul className="space-y-2 text-neutral-400">
              <li><Link className={LINK} href="/tools/whatsapp-link-generator">Link Generator</Link></li>
              <li><Link className={LINK} href="/tools/whatsapp-qr-code">QR Code</Link></li>
              <li><Link className={LINK} href="/tools/whatsapp-chat-widget">Chat Widget</Link></li>
              <li><Link className={LINK} href="/tools/whatsapp-template-generator">Template Generator</Link></li>
              <li><Link className={LINK} href="/tools/whatsapp-roi-calculator">ROI Calculator</Link></li>
              <li><Link className={LINK} href="/tools">All free tools</Link></li>
            </ul>
          </div>

          {/* Company and resources */}
          <div className="lg:col-span-2 space-y-2">
            <h3 className="text-sm font-semibold mb-3" style={H3_STYLE}>Company</h3>
            <ul className="space-y-2 text-neutral-400">
              <li><Link className={LINK} href="/about">About us</Link></li>
              <li><Link className={LINK} href="/blog">Blog</Link></li>
              <li><Link className={LINK} href="/faq">FAQ</Link></li>
              <li><Link className={LINK} href="/contact">Contact us</Link></li>
              <li><Link className={LINK} href="/privacy">Privacy Policy</Link></li>
              <li><Link className={LINK} href="/terms">Terms of Service</Link></li>
              <li><Link className={LINK} href="/refund-policy">Refund Policy</Link></li>
              <li><Link className={LINK} href="/acceptable-use">Acceptable Use</Link></li>
              <li><Link className={LINK} href="/data-processing-agreement">Data Processing Agreement</Link></li>
              <li><Link className={LINK} href="/disclaimer">Disclaimer</Link></li>
              <li><Link className={LINK} href="/data-deletion">Data deletion</Link></li>
              <li><a className={LINK} href={LEGAL.agencySite}>PerformanceMktg agency</a></li>
            </ul>
          </div>
        </div>

        {/* Legal row */}
        <div className="pt-5 border-t border-neutral-800/80 flex flex-col gap-3 text-xs text-neutral-400">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-center sm:text-left">
              © {year} {LEGAL.entityName}. PerfChat is a product of {LEGAL.entityName} (brand: PerformanceMktg).
              All rights reserved.
            </p>
            <div className="flex items-center space-x-3">
              <Link className={LINK} href="/privacy">Privacy Policy</Link>
              <span className="text-neutral-600">|</span>
              <Link className={LINK} href="/terms">Terms of Service</Link>
              <span className="text-neutral-600">|</span>
              <Link className={LINK} href="/disclaimer">Disclaimer</Link>
              <span className="text-neutral-600">|</span>
              <Link className={LINK} href="/data-deletion">Data deletion</Link>
            </div>
          </div>
          <p className="text-center sm:text-left text-neutral-500">
            PerfChat is not affiliated with, endorsed by, or sponsored by Meta or WhatsApp. WhatsApp and Meta are
            trademarks of Meta Platforms, Inc. All other names are trademarks of their respective owners.
          </p>
        </div>
      </div>
    </footer>
  )
}
