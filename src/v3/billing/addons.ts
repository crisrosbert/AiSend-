// src/v3/billing/addons.ts
//
// The add-on catalogue and prices live in src/lib/billing/addons.ts so the payment
// routes and this page share one list. Only the free tools are defined here.

export { ADDONS, addonPrice, getAddon, type Addon } from "@/lib/billing/addons";

export interface FreeTool {
  name: string;
  slug: string;
  blurb: string;
  icon: string;
}

/** Same tools as /tools. Links open /tools/<slug>. */
export const FREE_TOOLS: FreeTool[] = [
  { name: "AI Chatbot Widget", slug: "ai-chatbot-widget", blurb: "Add an AI chat bubble to any website", icon: "🤖" },
  { name: "WhatsApp Link Generator", slug: "whatsapp-link-generator", blurb: "Click-to-chat links with a ready message", icon: "🔗" },
  { name: "WhatsApp Bulk Sender", slug: "whatsapp-bulk-sender", blurb: "Send to a list from your own phone", icon: "📤" },
  { name: "WhatsApp QR Code", slug: "whatsapp-qr-code", blurb: "QR codes that open a chat with you", icon: "▦" },
  { name: "Template Generator", slug: "whatsapp-template-generator", blurb: "Draft message templates in seconds", icon: "📝" },
  { name: "Chat Button for Websites", slug: "whatsapp-chat-widget", blurb: "A floating WhatsApp button for your site", icon: "💬" },
  { name: "ROI Calculator", slug: "whatsapp-roi-calculator", blurb: "Compare WhatsApp, SMS and email returns", icon: "📈" },
  { name: "Text Formatter", slug: "whatsapp-text-formatter", blurb: "Bold, italic and lists for WhatsApp", icon: "✍️" },
  { name: "Catalogue Builder", slug: "whatsapp-catalog-builder", blurb: "Build a shareable product catalogue", icon: "🛍️" },
];
