// Product feature pages (/features/<slug>) and industry pages (/industries/<slug>).
// Copy describes only what PerfChat does today. No statistics, customers or
// partner claims. Feature availability can vary by plan.

export type Faq = { q: string; a: string }

export type FeaturePage = {
  slug: string
  nav: string
  title: string
  desc: string
  h1: string
  lead: string
  points: { t: string; d: string }[]
  steps: string[]
  related: string[] // feature slugs
  industries: string[] // industry slugs
  tools: { label: string; href: string }[]
  guides: { label: string; href: string }[]
  faq: Faq[]
}

export type IndustryPage = {
  slug: string
  nav: string
  title: string
  desc: string
  h1: string
  lead: string
  uses: { t: string; d: string }[]
  features: string[] // feature slugs
  note?: string
  faq: Faq[]
}

const T = {
  link: { label: 'WhatsApp Link Generator', href: '/tools/whatsapp-link-generator' },
  qr: { label: 'WhatsApp QR Code', href: '/tools/whatsapp-qr-code' },
  widget: { label: 'WhatsApp Chat Widget', href: '/tools/whatsapp-chat-widget' },
  tpl: { label: 'Template Generator', href: '/tools/whatsapp-template-generator' },
  roi: { label: 'ROI Calculator', href: '/tools/whatsapp-roi-calculator' },
  fmt: { label: 'Text Formatter', href: '/tools/whatsapp-text-formatter' },
  cat: { label: 'Catalog Builder', href: '/tools/whatsapp-catalog-builder' },
  bot: { label: 'AI Chatbot Widget', href: '/tools/ai-chatbot-widget' },
}

export const FEATURES: FeaturePage[] = [
  {
    slug: 'whatsapp-broadcast-campaigns',
    nav: 'WhatsApp Broadcast Campaigns',
    title: 'WhatsApp Broadcast Campaigns | PerfChat',
    desc: 'Send approved WhatsApp template messages to contacts who opted in, and track delivery and replies from one dashboard with PerfChat.',
    h1: 'WhatsApp broadcast campaigns',
    lead: 'Send offers, updates and reminders as approved WhatsApp templates to contacts who agreed to hear from you, and see what happened next.',
    points: [
      { t: 'Approved templates', d: 'Broadcasts use message templates reviewed by WhatsApp, as the platform requires for business-initiated messages.' },
      { t: 'Opted-in audiences', d: 'Choose contacts by tag or list. Send only to people who gave consent.' },
      { t: 'Delivery and read status', d: 'See which messages were delivered and read, so you know how a campaign performed.' },
      { t: 'Replies in your inbox', d: 'Replies land in the shared inbox, where your team can answer and move the lead forward.' },
    ],
    steps: ['Import or select opted-in contacts.', 'Pick an approved template and fill in the variables.', 'Send the broadcast and review delivery, reads and replies.'],
    related: ['template-message-manager', 'multi-agent-live-chat', 'analytics-reporting'],
    industries: ['ecommerce-d2c', 'education', 'real-estate'],
    tools: [T.tpl, T.roi, T.fmt],
    guides: [
      { label: 'WhatsApp broadcasting guide', href: '/blog/whatsapp-broadcasting-guide' },
      { label: 'Marketing or utility template?', href: '/blog/marketing-or-utility-whatsapp-template' },
    ],
    faq: [
      { q: 'Can I broadcast to any phone number?', a: 'No. Send only to contacts who opted in. WhatsApp can limit or restrict numbers that send unwanted messages.' },
      { q: 'Does WhatsApp charge for broadcasts?', a: 'WhatsApp charges for some message types under its own pricing, which depends on category and country. These charges are separate from PerfChat.' },
    ],
  },
  {
    slug: 'chatbot-automation',
    nav: 'Chatbot & Automation',
    title: 'WhatsApp Chatbot and Automation | PerfChat',
    desc: 'Automate welcome messages, follow-ups and routing, and let an AI agent answer common questions before handing over to your team.',
    h1: 'Chatbot and automation',
    lead: 'Set up no-code automations and an AI agent that handle first replies and repetitive work, with your team able to take over any chat.',
    points: [
      { t: 'No-code automations', d: 'Build rules triggered by incoming messages, new contacts and other events, without writing code.' },
      { t: 'AI agent', d: 'Answer common questions using your own business information, and hand over when a person is needed.' },
      { t: 'Follow-ups', d: 'Send timed follow-up messages so enquiries do not go cold.' },
      { t: 'Human handover', d: 'Your team can step into a conversation at any point.' },
    ],
    steps: ['Choose a trigger, such as a new message or a new contact.', 'Add actions: reply, tag, assign or update a lead stage.', 'Test the flow, switch it on, and review the logs.'],
    related: ['multi-agent-live-chat', 'crm-contact-management', 'whatsapp-broadcast-campaigns'],
    industries: ['ecommerce-d2c', 'healthcare', 'education'],
    tools: [T.bot, T.widget],
    guides: [
      { label: 'WhatsApp automation guide', href: '/blog/whatsapp-automation-guide' },
      { label: 'Where to see website chatbot leads', href: '/blog/where-to-see-website-chatbot-leads' },
    ],
    faq: [
      { q: 'Will the AI agent answer everything?', a: 'It answers questions it has information for and hands over the rest to your team. You stay in control of what it can say.' },
      { q: 'Can a person take over a chat?', a: 'Yes. Any teammate can open the conversation and reply.' },
    ],
  },
  {
    slug: 'multi-agent-live-chat',
    nav: 'Multi-Agent Live Chat',
    title: 'WhatsApp Shared Team Inbox | PerfChat',
    desc: 'One shared WhatsApp inbox for your whole team. Assign chats, add internal notes and see full conversation history.',
    h1: 'Multi-agent live chat',
    lead: 'Let your whole team reply from one WhatsApp number, with clear ownership of every conversation.',
    points: [
      { t: 'Shared inbox', d: 'Every WhatsApp conversation in one place, visible to the people you choose.' },
      { t: 'Assignment', d: 'Assign each chat to a teammate so nothing is answered twice or missed.' },
      { t: 'Internal notes', d: 'Leave notes for teammates that the customer cannot see.' },
      { t: 'Quick replies', d: 'Save common answers and reuse them in one click.' },
    ],
    steps: ['Connect your WhatsApp Business number.', 'Invite teammates and set their access.', 'Assign chats and reply from one inbox.'],
    related: ['chatbot-automation', 'crm-contact-management', 'template-message-manager'],
    industries: ['ecommerce-d2c', 'healthcare', 'real-estate'],
    tools: [T.widget, T.link],
    guides: [
      { label: 'WhatsApp Business app vs API', href: '/blog/whatsapp-business-web-desktop-vs-app' },
      { label: 'WhatsApp chat widget best practices', href: '/blog/whatsapp-chat-widget-best-practices' },
    ],
    faq: [
      { q: 'How many team members can I add?', a: 'The number depends on your plan. See your plan details inside the app.' },
      { q: 'Can several people use one number?', a: 'Yes. On the WhatsApp Business Platform, a team can work on one number through a shared inbox.' },
    ],
  },
  {
    slug: 'crm-contact-management',
    nav: 'CRM & Contact Management',
    title: 'WhatsApp CRM and Contact Management | PerfChat',
    desc: 'Keep contacts, tags, custom fields and a lead pipeline in one place, linked to every WhatsApp conversation.',
    h1: 'CRM and contact management',
    lead: 'See who a customer is, what they asked, and where the deal stands, all next to the WhatsApp conversation.',
    points: [
      { t: 'Contacts and tags', d: 'Store contacts with tags and custom fields, and import lists from CSV.' },
      { t: 'Duplicate handling', d: 'Avoid duplicate contacts so each person has one history.' },
      { t: 'Sales pipeline', d: 'Move deals through stages on a board, linked to the conversation.' },
      { t: 'Lead sources', d: 'See where leads came from, such as ads, forms or your website widget.' },
    ],
    steps: ['Import contacts or let them arrive through chats and forms.', 'Tag contacts and set pipeline stages.', 'Follow up with the right people at the right time.'],
    related: ['multi-agent-live-chat', 'chatbot-automation', 'analytics-reporting'],
    industries: ['real-estate', 'education', 'ecommerce-d2c'],
    tools: [T.link, T.qr],
    guides: [
      { label: 'WhatsApp marketing guide', href: '/blog/whatsapp-marketing-guide' },
      { label: 'How to calculate campaign ROI', href: '/blog/how-to-calculate-whatsapp-campaign-roi' },
    ],
    faq: [
      { q: 'Can I import my existing contacts?', a: 'You can import a CSV. Use only contacts who agreed to be messaged on WhatsApp.' },
      { q: 'Who owns the contact data?', a: 'You do. See our Privacy Policy for how data is processed.' },
    ],
  },
  {
    slug: 'template-message-manager',
    nav: 'Template Message Manager',
    title: 'WhatsApp Template Message Manager | PerfChat',
    desc: 'Create, submit and manage WhatsApp message templates, and reuse saved replies, from one place in PerfChat.',
    h1: 'Template message manager',
    lead: 'Create templates, submit them for WhatsApp approval, and keep your approved messages organised.',
    points: [
      { t: 'Create and submit', d: 'Write templates with variables and buttons, and submit them for review.' },
      { t: 'Track status', d: 'See which templates are approved, pending or rejected.' },
      { t: 'Template library', d: 'Start from ready examples and adapt them to your business.' },
      { t: 'Saved replies', d: 'Keep canned replies for everyday chat answers.' },
    ],
    steps: ['Write the template and choose its category.', 'Submit it for WhatsApp review.', 'Use it in broadcasts and automations once approved.'],
    related: ['whatsapp-broadcast-campaigns', 'chatbot-automation', 'multi-agent-live-chat'],
    industries: ['ecommerce-d2c', 'education', 'healthcare'],
    tools: [T.tpl, T.fmt],
    guides: [
      { label: 'Why templates get rejected', href: '/blog/why-whatsapp-templates-get-rejected' },
      { label: 'Marketing or utility template?', href: '/blog/marketing-or-utility-whatsapp-template' },
    ],
    faq: [
      { q: 'Who approves templates?', a: "WhatsApp reviews templates. PerfChat helps you create and submit them, but approval is WhatsApp's decision." },
      { q: 'How long does approval take?', a: 'Timing is decided by WhatsApp and can vary.' },
    ],
  },
  {
    slug: 'catalog-commerce',
    nav: 'Product Catalogue for AI Agent',
    title: 'Product Catalogue for Your AI Agent | PerfChat',
    desc: 'Keep your products and prices in PerfChat so the AI agent can answer product questions, and prepare product data with the free Catalog Builder.',
    h1: 'Product catalogue for your AI agent',
    lead: 'Keep your products and prices in one place so your AI agent can answer customer questions about them, and hand over to your team when needed.',
    points: [
      { t: 'Product catalogue', d: 'Keep your products and prices in PerfChat so the AI agent can answer questions about them.' },
      { t: 'Human handover', d: 'When a customer needs a person, the chat goes to your team.' },
      { t: 'Catalogue builder tool', d: 'Use the free Catalog Builder to prepare product data from a website.' },
    ],
    steps: ['Add or import your products.', 'Turn on the AI agent so it can answer product questions.', 'Review the conversations in the shared inbox.'],
    related: ['chatbot-automation', 'whatsapp-broadcast-campaigns', 'crm-contact-management'],
    industries: ['ecommerce-d2c', 'healthcare', 'education'],
    tools: [T.cat, T.link],
    guides: [{ label: 'WhatsApp link with a prefilled message', href: '/blog/whatsapp-link-with-prefilled-message' }],
    faq: [
      { q: 'Do I need a catalogue to start?', a: 'No. You can start with chats and add products later.' },
      { q: 'Does this use the WhatsApp in-chat catalogue or payments?', a: 'No. Products are kept in PerfChat for your AI agent. We do not manage Meta commerce catalogues or in-chat payments.' },
    ],
  },
  {
    slug: 'analytics-reporting',
    nav: 'Analytics & Reporting',
    title: 'WhatsApp Analytics and Reporting | PerfChat',
    desc: 'See response times, daily message volume, pipeline stages and campaign results in the PerfChat dashboard.',
    h1: 'Analytics and reporting',
    lead: 'One dashboard for how fast your team replies, how many conversations you handle and how your leads move.',
    points: [
      { t: 'Response times', d: 'See how quickly your team answers new messages.' },
      { t: 'Conversation volume', d: 'Track daily message and conversation counts.' },
      { t: 'Pipeline view', d: 'See how many leads sit in each stage.' },
      { t: 'Campaign results', d: 'Review delivery, reads and replies for each broadcast.' },
    ],
    steps: ['Connect your WhatsApp number and start messaging.', 'Open the dashboard to see activity.', 'Use the numbers to improve replies and campaigns.'],
    related: ['whatsapp-broadcast-campaigns', 'crm-contact-management', 'multi-agent-live-chat'],
    industries: ['ecommerce-d2c', 'real-estate', 'education'],
    tools: [T.roi],
    guides: [{ label: 'How to calculate WhatsApp campaign ROI', href: '/blog/how-to-calculate-whatsapp-campaign-roi' }],
    faq: [
      { q: 'Do reports include sales?', a: 'When your team records lead stages and deal values in PerfChat, the pipeline reflects them.' },
      { q: 'Can I export my data?', a: 'You can export your data from Settings. See the data export option in the app.' },
    ],
  },
  {
    slug: 'api-integrations',
    nav: 'API & Integrations',
    title: 'WhatsApp API and Integrations | PerfChat',
    desc: 'Connect your WhatsApp Business account, website chat widget and lead sources to PerfChat, with API access for developers.',
    h1: 'API and integrations',
    lead: 'Connect your WhatsApp Business account and the places your leads come from, so everything lands in one inbox.',
    points: [
      { t: 'WhatsApp Business connection', d: "Connect your own number through Meta's Embedded Signup." },
      { t: 'Website widget', d: 'Add a WhatsApp chat widget to your website and capture leads.' },
      { t: 'Lead sources', d: 'Bring in leads from your website widget and import, and see their source.' },
      { t: 'API access', d: 'Use API keys to connect your own systems. Ask us for what is available on your plan.' },
    ],
    steps: ['Connect your WhatsApp Business account.', 'Add the website widget and connect lead sources.', 'Use the API for custom workflows if you need them.'],
    related: ['chatbot-automation', 'crm-contact-management', 'analytics-reporting'],
    industries: ['ecommerce-d2c', 'real-estate', 'education'],
    tools: [T.widget, T.bot],
    guides: [
      { label: 'WhatsApp Business API guide', href: '/blog/official-whatsapp-business-api' },
      { label: 'What is a BSP?', href: '/blog/whatsapp-business-solution-provider-bsp' },
    ],
    faq: [
      { q: 'Is PerfChat affiliated with Meta or WhatsApp?', a: 'No. PerfChat is built on the WhatsApp Business Platform and is not affiliated with or endorsed by Meta or WhatsApp.' },
      { q: 'Where do I see what is available?', a: 'The Integrations page inside the app lists what you can connect.' },
    ],
  },
]

export const INDUSTRIES: IndustryPage[] = [
  {
    slug: 'ecommerce-d2c',
    nav: 'E-commerce & D2C',
    title: 'WhatsApp for E-commerce and D2C | PerfChat',
    desc: 'Answer product questions, share offers with opted-in customers and keep orders organised with WhatsApp and PerfChat.',
    h1: 'WhatsApp for e-commerce and D2C',
    lead: 'Shoppers ask questions before they buy. PerfChat helps you answer fast and follow up properly.',
    uses: [
      { t: 'Pre-sale questions', d: 'Answer sizes, prices and delivery questions quickly, with an AI agent for the common ones.' },
      { t: 'Order updates', d: 'Send order and delivery updates as approved utility templates to customers.' },
      { t: 'Offers to opted-in customers', d: 'Send campaigns to customers who agreed to receive them.' },
      { t: 'Enquiry follow-up', d: 'Follow up on enquiries that did not convert yet.' },
    ],
    features: ['catalog-commerce', 'whatsapp-broadcast-campaigns', 'chatbot-automation', 'template-message-manager'],
    faq: [{ q: 'Can I connect my store?', a: 'Use the Integrations page and the API. Ask us what is available for your store platform.' }],
  },
  {
    slug: 'healthcare',
    nav: 'Healthcare',
    title: 'WhatsApp for Clinics and Healthcare | PerfChat',
    desc: 'Appointment enquiries, reminders and follow-ups for clinics on WhatsApp, with a shared inbox for your front desk.',
    h1: 'WhatsApp for clinics and healthcare',
    lead: 'Handle appointment enquiries and reminders from one shared inbox, without losing messages.',
    uses: [
      { t: 'Appointment enquiries', d: 'Collect appointment requests in chat and keep them in one list.' },
      { t: 'Reminders', d: 'Send appointment reminders as approved templates to opted-in patients.' },
      { t: 'Front-desk inbox', d: 'Let reception share one WhatsApp number and assign chats.' },
      { t: 'Follow-ups', d: 'Follow up after visits with approved messages.' },
    ],
    features: ['multi-agent-live-chat', 'template-message-manager', 'chatbot-automation', 'crm-contact-management'],
    note: "Do not send sensitive medical details over WhatsApp unless you have the patient's consent and follow the rules that apply to your practice. PerfChat is a messaging tool and does not provide medical or legal advice.",
    faq: [{ q: 'Is PerfChat medical software?', a: 'No. It is a WhatsApp messaging and CRM tool. You are responsible for how you use it with patient information.' }],
  },
  {
    slug: 'education',
    nav: 'Education',
    title: 'WhatsApp for Education and Coaching | PerfChat',
    desc: 'Handle admission enquiries, send batch updates and follow up with parents and students on WhatsApp using PerfChat.',
    h1: 'WhatsApp for education and coaching',
    lead: 'Parents and students message first. Reply quickly, keep track of each enquiry and follow up on time.',
    uses: [
      { t: 'Admission enquiries', d: 'Collect enquiries from ads and your website in one inbox.' },
      { t: 'Batch and class updates', d: 'Send schedule and fee reminders to opted-in contacts using approved templates.' },
      { t: 'Counsellor follow-up', d: 'Assign leads to counsellors and track each stage.' },
      { t: 'Demo class booking', d: 'Collect demo requests in chat.' },
    ],
    features: ['crm-contact-management', 'whatsapp-broadcast-campaigns', 'chatbot-automation', 'multi-agent-live-chat'],
    faq: [{ q: 'Can I message students and parents?', a: 'Yes, if they opted in to receive WhatsApp messages from you.' }],
  },
  {
    slug: 'real-estate',
    nav: 'Real Estate',
    title: 'WhatsApp for Real Estate | PerfChat',
    desc: 'Capture property leads from ads and your website, route them to the right agent and follow up on WhatsApp with PerfChat.',
    h1: 'WhatsApp for real estate',
    lead: 'Property enquiries come from many places. Bring them into one inbox and follow up before they go cold.',
    uses: [
      { t: 'Lead capture', d: 'Bring leads from ads, forms and your website widget into one inbox.' },
      { t: 'Agent assignment', d: 'Assign each lead to an agent and track the stage.' },
      { t: 'Site-visit reminders', d: 'Remind interested buyers about visits with approved templates.' },
      { t: 'Project updates', d: 'Share new launches with contacts who opted in.' },
    ],
    features: ['crm-contact-management', 'multi-agent-live-chat', 'whatsapp-broadcast-campaigns', 'api-integrations'],
    faq: [{ q: 'Can I see where each lead came from?', a: 'Yes. PerfChat records lead sources where the source is connected.' }],
  },
]

export const FEATURE_BY_SLUG: Record<string, FeaturePage> = Object.fromEntries(FEATURES.map((f) => [f.slug, f]))
export const INDUSTRY_BY_SLUG: Record<string, IndustryPage> = Object.fromEntries(INDUSTRIES.map((i) => [i.slug, i]))
