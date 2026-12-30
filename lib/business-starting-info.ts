import { LEGAL_NAME, LEGAL_NAME_AR, STORE_NAME } from './store-identity'
/**
 * Single source of truth for all storefront personalization: brand identity,
 * contact and legal details, copy/SEO, navigation, social links, payment
 * options, homepage carousel and branding.
 *
 * Import this module wherever storefront personalization is used. It is
 * client-safe; initial seed account credentials live outside git in
 * `.secrets/seed-users.json` (loaded by `business-seed-users.ts`) so password
 * hashes never enter the repository or a client bundle.
 */
export const businessStartingInfo = {
  identity: {
    publicNameEn: STORE_NAME,
    publicNameAr: STORE_NAME,
    legalNameEn: LEGAL_NAME,
    legalNameAr: LEGAL_NAME_AR,
    domain: 'https://www.hdhderma.com',
  },
  contact: {
    email: 'contact@hdhderma.com',
    phone: '+966545082773',
    addressEn:
      'Prince Bandar ibn Abdulaziz Road, Khalij District, East Riyadh, Saudi Arabia',
    addressAr: 'طريق الأمير بندر بن عبدالعزيز - حي الخليج - شرق الرياض',
  },
  legal: {
    vatNumber: '310161142300003',
    crNumber: '1185102259',
    nationalAddress: 'RFKB4744',
    street: 'Prince Bandar ibn Abdulaziz Road',
    buildingNumber: '1234',
    citySubdivision: 'Khalij District',
    city: 'Riyadh',
    postalCode: '12211',
    country: 'SA',
  },
  branding: {
    // Colored wordmark for light backgrounds, emails and SEO assets.
    logo: '/images/naqaa/logo/hdh-logo-primary.svg',
    // White wordmark for primary/dark surfaces (header, admin bar, dark footer).
    logoOnDark: '/images/naqaa/logo/hdh-logo-white.svg',
    favicon: '/favicon.ico',
    primaryColor: '#205d83',
    accentColor: '#cb90a0',
    fontFamily: 'cairo',
  },
  socialLinks: [
    { name: 'Instagram', url: 'https://www.instagram.com/hdhskincare/' },
    { name: 'X', url: 'https://www.x.com/hdhskincare/' },
    { name: 'WhatsApp', url: 'https://wa.me/966545082773' },
  ],
  copy: {
    seoDescription:
      'Shop HDH Derma skincare and trusted pharmacy essentials at HDH Store. Authentic health, beauty and personal care products delivered across Saudi Arabia.',
    seoDescriptionAr:
      'تسوّق منتجات HDH Derma للعناية بالبشرة ومستلزمات الصيدلية الموثوقة من HDH Store. منتجات أصلية للعناية بالصحة والجمال والتوصيل لجميع مناطق السعودية.',
    shortBio:
      'HDH Store is your trusted Saudi pharmacy for HDH Derma skincare and curated health, beauty and personal care essentials — authentic products, secure checkout and fast delivery across the Kingdom.',
    shortBioAr:
      'HDH Store وجهتك الموثوقة في المملكة لمنتجات HDH Derma للعناية بالبشرة ومستحضرات الصحة والجمال والعناية الشخصية المنتقاة بعناية — منتجات أصلية، دفع آمن، وتوصيل سريع.',
    description:
      'HDH Store brings dermatologist-inspired skincare and everyday pharmacy essentials together in one place. Explore the HDH Derma range alongside carefully selected health, beauty and personal care products, all backed by knowledgeable pharmacists, secure Moyasar payments and reliable delivery across Saudi Arabia. Your health and confidence, cared for every day.',
    descriptionAr:
      'تجمع HDH Store بين العناية بالبشرة المستوحاة من خبرة الصيادلة ومستلزمات الصيدلية اليومية في مكان واحد. اكتشف مجموعة HDH Derma إلى جانب منتجات مختارة للعناية بالصحة والجمال والعناية الشخصية، مع دفع آمن عبر ميسر وتوصيل موثوق لجميع مناطق المملكة العربية السعودية.',
    keywords:
      'HDH Store, HDH Derma, skincare, pharmacy, health care, beauty, personal care, Saudi Arabia',
    slogan: 'Healthy skin, trusted pharmacy care.',
    copyright: '2026, HDH Store. All rights reserved.',
  },
  features: {
    reviews: true,
    browsingHistory: true,
    cashOnDelivery: false,
  },
  navigation: {
    header: [
      { name: 'Shop', href: '/search' },
      { name: 'Best Sellers', href: '/search?tag=best-seller' },
      { name: 'New Arrivals', href: '/search?tag=new-arrival' },
      { name: 'About Us', href: '/page/about-us' },
      { name: 'Contact Us', href: '/page/contact-us' },
    ],
    footer: [
      {
        title: 'Customer Service',
        links: [
          { name: 'Contact Us', href: '/page/contact-us' },
          { name: 'Shipping', href: '/page/shipping' },
          { name: 'Returns', href: '/page/returns-policy' },
        ],
      },
      {
        title: 'Company',
        links: [
          { name: 'About Us', href: '/page/about-us' },
          { name: 'Privacy Policy', href: '/page/privacy-policy' },
          { name: 'Conditions of Use', href: '/page/conditions-of-use' },
        ],
      },
    ],
  },
  commerce: {
    paymentMethods: [{ name: 'Moyasar' }],
    defaultPaymentMethod: 'Moyasar',
    // Never offered to customers; kept only so legacy orders/webhooks can
    // still be recognized. Cash On Delivery stays hidden until
    // `features.cashOnDelivery` (and the admin payment-method list) is enabled.
    disabledPaymentProviders: ['stripe', 'paypal'],
    invoice: {
      prefix: 'NEM',
      sequenceLength: 6,
    },
  },
  carousel: [
    {
      title: 'HDH Whitening Cream',
      buttonCaption: 'Shop Now',
      image: '/images/naqaa/logo/kosha-hdh.png',
      url: '/product/hdh-whitening-cream-75ml',
    },
    {
      title: 'HDH Repair Cream',
      buttonCaption: 'Shop Now',
      image: '/images/naqaa/logo/hdh-sea-1.png',
      url: '/product/hdh-repair',
    },
    {
      title: 'HDH Cleanser',
      buttonCaption: 'Shop Now',
      image: '/images/naqaa/logo/cloud1-hdh.png',
      url: '/product/hdh-cleanser',
    },
  ],
} as const

/** Localized brand copy for a locale (`ar` uses the supplied Arabic copy). */
export function getLocalizedCopy(locale: string) {
  return locale.toLowerCase().startsWith('ar')
    ? {
        seoDescription: businessStartingInfo.copy.seoDescriptionAr,
        description: businessStartingInfo.copy.descriptionAr,
        shortBio: businessStartingInfo.copy.shortBioAr,
      }
    : {
        seoDescription: businessStartingInfo.copy.seoDescription,
        description: businessStartingInfo.copy.description,
        shortBio: businessStartingInfo.copy.shortBio,
      }
}

/**
 * Use the Arabic default SEO description for Arabic pages unless an admin
 * has explicitly customised the configured description.
 */
export function resolveSeoDescription(
  locale: string,
  configured?: string | null
): string {
  const value = configured?.trim()
  if (
    value &&
    value !== businessStartingInfo.copy.seoDescription &&
    value !== businessStartingInfo.copy.seoDescriptionAr
  ) {
    return value
  }
  return getLocalizedCopy(locale).seoDescription
}

const arabicDefaults = {
  slogan: 'بشرة صحية، عناية صيدلية موثوقة.',
  copyright: '2026، HDH Store. جميع الحقوق محفوظة.',
}

/** Localize default slogan/copyright/address while preserving admin overrides. */
export function resolveStoreSlogan(locale: string, configured?: string | null) {
  const value = configured?.trim()
  if (
    locale.toLowerCase().startsWith('ar') &&
    (!value || value === businessStartingInfo.copy.slogan)
  ) {
    return arabicDefaults.slogan
  }
  return value || businessStartingInfo.copy.slogan
}

export function resolveStoreCopyright(
  locale: string,
  configured?: string | null
) {
  const value = configured?.trim()
  if (
    locale.toLowerCase().startsWith('ar') &&
    (!value || value === businessStartingInfo.copy.copyright)
  ) {
    return arabicDefaults.copyright
  }
  return value || businessStartingInfo.copy.copyright
}

export function resolveStoreAddress(locale: string, configured?: string | null) {
  const value = configured?.trim()
  if (
    locale.toLowerCase().startsWith('ar') &&
    (!value || value === businessStartingInfo.contact.addressEn)
  ) {
    return businessStartingInfo.contact.addressAr
  }
  return value || businessStartingInfo.contact.addressEn
}

export default businessStartingInfo
