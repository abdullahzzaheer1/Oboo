/**
 * The Website app: a company's own small website, made of blocks dragged onto pages.
 * The blocks, the colour themes and the starter pages live here, so the server, the builder and the
 * public site all read them the same way.
 */
import { z } from 'zod';

/** Colour themes. White text only ever stands on `deep`. */
export const SITE_THEMES = {
  sunset: { name: 'Sunset', deep: '#b94305', main: '#f26b1d', soft: '#ffe2d0', paper: '#fff8f2' },
  ocean: { name: 'Ocean', deep: '#0b4f8a', main: '#1d7fd6', soft: '#dceafa', paper: '#f4f9ff' },
  garden: { name: 'Garden', deep: '#1f6b46', main: '#2f9e66', soft: '#d6f0e1', paper: '#f5fbf7' },
  berry: { name: 'Berry', deep: '#8a1f5c', main: '#d6408f', soft: '#fbe0ea', paper: '#fff6fa' },
} as const;
export type SiteTheme = keyof typeof SITE_THEMES;
export const SITE_THEME_KEYS = Object.keys(SITE_THEMES) as [SiteTheme, ...SiteTheme[]];

/** Drawn pictures a top banner can carry. */
export const HERO_ART = ['shop', 'factory', 'kitchen', 'office', 'none'] as const;
export type HeroArt = (typeof HERO_ART)[number];

const line = (max: number) => z.string().trim().max(max);
const needed = (max: number, what: string) => z.string().trim().min(1, `Write ${what}`).max(max);

/**
 * Where a button goes: a page of the site by its address (`contact`), a place on the page (`#contact`),
 * a full web address, an email or a phone number. Nothing else, so no script can hide in a link.
 */
export const siteLinkSchema = line(300).refine(
  (v) =>
    v === '' ||
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ||
    /^#[a-z0-9-]+$/.test(v) ||
    /^https?:\/\/[^\s"'<>]+$/i.test(v) ||
    /^(mailto|tel):[^\s"'<>]+$/i.test(v),
  'Use a page address like "contact", a full https:// address, mailto: or tel:',
);

const blockId = z.string().regex(/^[a-z0-9]{1,24}$/i, 'Bad block id');

export const heroBlock = z.object({
  id: blockId,
  type: z.literal('hero'),
  title: needed(120, 'a title'),
  text: line(400),
  button: line(40),
  link: siteLinkSchema,
  art: z.enum(HERO_ART),
});
export const textBlock = z.object({
  id: blockId,
  type: z.literal('text'),
  heading: line(120),
  body: needed(3000, 'some text'),
});
export const featuresBlock = z.object({
  id: blockId,
  type: z.literal('features'),
  heading: line(120),
  items: z
    .array(z.object({ title: needed(60, 'a title for each point'), text: line(240) }))
    .min(1, 'Keep at least one point')
    .max(6, 'Six points at most'),
});
export const productsBlock = z.object({
  id: blockId,
  type: z.literal('products'),
  heading: line(120),
  count: z.int().min(1).max(12),
});
export const imageBlock = z.object({
  id: blockId,
  type: z.literal('image'),
  url: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\/[^\s"'<>]+$/i, 'Paste a picture address that starts with https://'),
  alt: line(160),
  caption: line(200),
});
export const quoteBlock = z.object({
  id: blockId,
  type: z.literal('quote'),
  quote: needed(400, 'what the customer said'),
  author: line(80),
});
export const contactBlock = z.object({
  id: blockId,
  type: z.literal('contact'),
  heading: line(120),
  text: line(400),
  button: line(40),
});

export const siteBlockSchema = z.discriminatedUnion('type', [
  heroBlock,
  textBlock,
  featuresBlock,
  productsBlock,
  imageBlock,
  quoteBlock,
  contactBlock,
]);
export type SiteBlock = z.infer<typeof siteBlockSchema>;
export type SiteBlockType = SiteBlock['type'];

export const MAX_BLOCKS = 40;
export const pageSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Give the page an address')
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use small letters, numbers and dashes, like "about-us"');

export const sitePageSchema = z.object({
  title: needed(60, 'a page name'),
  slug: pageSlugSchema,
  published: z.boolean(),
  blocks: z
    .array(siteBlockSchema)
    .max(MAX_BLOCKS, `${MAX_BLOCKS} blocks at most on one page`)
    .refine((list) => new Set(list.map((b) => b.id)).size === list.length, 'Two blocks have the same id')
    .refine((list) => list.filter((b) => b.type === 'contact').length <= 1, 'One contact form per page'),
});
export type SitePageInput = z.infer<typeof sitePageSchema>;
export const newPageSchema = sitePageSchema.pick({ title: true, slug: true });

export const siteSettingsSchema = z.object({
  name: needed(80, 'the site name'),
  theme: z.enum(SITE_THEME_KEYS),
  published: z.boolean(),
});

/** What a visitor sends through the contact form of a site. `extra` is a trap field people never see. */
export const siteContactSchema = z.object({
  name: needed(80, 'your name'),
  email: z.email('Write a real email address').max(160),
  phone: line(30).optional(),
  message: needed(2000, 'a message'),
  page: pageSlugSchema.optional(),
  extra: z.string().max(200).optional(),
});

/** What each block is called in the builder, with one line about it. */
export const BLOCK_INFO: Record<SiteBlockType, { name: string; about: string }> = {
  hero: { name: 'Top banner', about: 'Big title, a line and a button' },
  text: { name: 'Text', about: 'A heading and a few lines' },
  features: { name: 'Why us', about: 'Up to six short points' },
  products: { name: 'Products', about: 'Live from your Products app' },
  image: { name: 'Picture', about: 'A photo from a web address' },
  quote: { name: 'Customer words', about: 'What a happy customer said' },
  contact: { name: 'Contact form', about: 'Messages land in your CRM' },
};
export const BLOCK_TYPES = Object.keys(BLOCK_INFO) as SiteBlockType[];

/** A fresh block of a type, filled with words a company can keep or change. */
export function newBlock(type: SiteBlockType, id: string): SiteBlock {
  switch (type) {
    case 'hero':
      return {
        id,
        type,
        title: 'A big welcome',
        text: 'Say in one line what you do and why people like it.',
        button: 'Contact us',
        link: '#contact',
        art: 'shop',
      };
    case 'text':
      return { id, type, heading: 'About us', body: 'Tell your story in a few short lines.' };
    case 'features':
      return {
        id,
        type,
        heading: 'Why people choose us',
        items: [
          { title: 'Good quality', text: 'Made with care, checked twice.' },
          { title: 'Fair prices', text: 'No surprises on the bill.' },
          { title: 'Fast service', text: 'We answer the same day.' },
        ],
      };
    case 'products':
      return { id, type, heading: 'Our products', count: 6 };
    case 'image':
      return {
        id,
        type,
        url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8',
        alt: '',
        caption: '',
      };
    case 'quote':
      return { id, type, quote: 'Great service and lovely people.', author: 'A happy customer' };
    case 'contact':
      return {
        id,
        type,
        heading: 'Get in touch',
        text: 'Send us a message and we will answer soon.',
        button: 'Send message',
      };
  }
}

interface StarterWords {
  art: HeroArt;
  hero: string;
  line: string;
  points: [string, string][];
  about: string;
}

const STARTER: Record<string, StarterWords> = {
  retail: {
    art: 'shop',
    hero: 'Fresh styles, fair prices',
    line: 'Visit our shop or send us a message. We keep what you need in stock.',
    points: [
      ['New stock every week', 'Fresh arrivals on our shelves all the time.'],
      ['Friendly help', 'Ask us anything, we know every product.'],
      ['Easy returns', 'Not happy? Bring it back within 7 days.'],
    ],
    about: 'We are a family shop that cares about every customer who walks in.',
  },
  manufacturing: {
    art: 'factory',
    hero: 'Made well, delivered on time',
    line: 'We make quality goods in our own factory and ship them in bulk.',
    points: [
      ['Our own factory', 'Every step under one roof.'],
      ['Checked quality', 'Each batch is tested before it leaves.'],
      ['Bulk orders', 'From small runs to full containers.'],
    ],
    about: 'Our team has been making goods with care for years, for shops and brands near and far.',
  },
  distribution: {
    art: 'factory',
    hero: 'The right goods, at the right time',
    line: 'We supply shops and businesses with what they sell every day.',
    points: [
      ['Wide range', 'Hundreds of products from trusted makers.'],
      ['Quick delivery', 'Orders out the same or next day.'],
      ['Trade prices', 'Better prices the more you order.'],
    ],
    about: 'We connect makers with shops, and keep the shelves of our customers full.',
  },
  services: {
    art: 'office',
    hero: 'Experts you can count on',
    line: 'Tell us what you need and we will get it done, on time and on budget.',
    points: [
      ['Skilled team', 'People who know their trade.'],
      ['Clear prices', 'You know the cost before we start.'],
      ['Always reachable', 'A real person answers every message.'],
    ],
    about: 'We help businesses and families with work done properly the first time.',
  },
  hospitality: {
    art: 'kitchen',
    hero: 'Good food, warm welcome',
    line: 'Come and eat with us, or order ahead for your family and friends.',
    points: [
      ['Fresh every day', 'Cooked from fresh ingredients each morning.'],
      ['Cosy place', 'Seats for families and groups.'],
      ['Parties and events', 'We cater for every occasion.'],
    ],
    about: 'Our kitchen brings people together over food made with love.',
  },
};

/** The pages a new website starts with, worded for the kind of business. */
export function starterPages(
  company: string,
  industry: string | null | undefined,
): (SitePageInput & { isHome: boolean })[] {
  const w = STARTER[industry ?? ''] ?? STARTER.services;
  return [
    {
      title: 'Home',
      slug: 'home',
      isHome: true,
      published: true,
      blocks: [
        {
          id: 'b1',
          type: 'hero',
          title: w.hero,
          text: w.line,
          button: 'Contact us',
          link: 'contact',
          art: w.art,
        },
        {
          id: 'b2',
          type: 'features',
          heading: `Why choose ${company}`,
          items: w.points.map(([title, text]) => ({ title, text })),
        },
        { id: 'b3', type: 'products', heading: 'Popular right now', count: 6 },
        {
          id: 'b4',
          type: 'quote',
          quote: 'Friendly people and great quality. We keep coming back.',
          author: 'A happy customer',
        },
      ],
    },
    {
      title: 'About us',
      slug: 'about',
      isHome: false,
      published: true,
      blocks: [{ id: 'b1', type: 'text', heading: `About ${company}`, body: w.about }],
    },
    {
      title: 'Contact',
      slug: 'contact',
      isHome: false,
      published: true,
      blocks: [
        {
          id: 'b1',
          type: 'contact',
          heading: 'Send us a message',
          text: 'Tell us what you are looking for. We answer within one working day.',
          button: 'Send message',
        },
      ],
    },
  ];
}
