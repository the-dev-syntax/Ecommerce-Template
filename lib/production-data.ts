import type {
  Data,
  IProductInput,
  ISettingInput,
  IUserInput,
  IWebPageInput,
} from '@/types'
import { i18n } from '@/i18n-config'
import { normalizeSaudiPhone } from './phone'
import { normalizeExpiryDate } from './product-expiry'
import { slugify } from './utils'

/**
 * PRODUCTION SEED DATA — Essential Vital
 * =====================================
 * Real business data for the production seed (`npm run seed:production`).
 * All placeholders have been replaced. Run `npm run check:production-data`
 * before seeding against an empty database.
 */

const settings: ISettingInput[] = [
  {
    market: 'SA',
    brand: {
      logoDark: '/icons/EV_org-sky.svg',
      favicon: '/favicon.ico',
      emailLogo: '/icons/EV_org-sky.svg',
      primaryColor: '#eab308',
      accentColor: '#0ea5e9',
      fontFamily: 'cairo',
      socialLinks: [
        { name: 'Instagram', url: 'https://instagram.com/essentialvital' },
        { name: 'X', url: 'https://x.com/essentialvital' },
        { name: 'WhatsApp', url: 'https://wa.me/966500000000' },
      ],
    },
    seo: {
      titleTemplate: '%s | Essential Vital',
      defaultDescription:
        'Discover premium, science-backed supplements designed to support your health and wellness goals.',
      ogImage: '/opengraph-image.png',
      twitterHandle: '',
    },
    features: {
      reviews: true,
      browsingHistory: true,
      cashOnDelivery: true,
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
    email: {
      senderName: 'Essential Vital',
      senderEmail: 'contact@EssentialVital.com',
      replyTo: '',
    },
    emailTemplates: {
      receipt: {
        subject: 'Order confirmation',
        heading: 'Thank you for your order',
        intro:
          'We have received your order and will notify you when it ships.',
        footer: 'Thank you for shopping with us.',
      },
      review: {
        subject: 'Review your order items',
        heading: 'How was your order?',
        intro: 'Tell us what you think about the products you received.',
        footer: 'Your feedback helps other customers.',
      },
      reset: {
        subject: 'Reset your password',
        heading: 'Reset your password',
        intro:
          'We received a request to reset your password. Use the button below to choose a new one.',
        footer:
          'If you did not request this, you can safely ignore this email.',
      },
      verification: {
        subject: '{token} - Verify your email address',
        heading: 'Verify your email address',
        intro:
          'Thank you for signing up. Enter the verification code below to complete your registration.',
        footer:
          'If you did not request this email, you can safely ignore it.',
      },
    },
    seller: {
      legalNameEn: 'NAKAA ELSEHA MEDICAL PHARMACY',
      legalNameAr: 'صيدلية نقاء الصحة الطبية',
      vatNumber: '310161142300003',
      crNumber: '1185102259',
      nationalAddress: 'RFKB4744',
      street: 'King Fahd Road',
      buildingNumber: '1234',
      citySubdivision: 'Al Olaya',
      city: 'Riyadh',
      postalCode: '12211',
      country: 'SA',
      email: 'contact@EssentialVital.com',
      phone: '+966500000000',
    },
    invoice: {
      prefix: 'NEM',
      sequenceLength: 6,
    },
    common: {
      freeShippingMinPrice: 35,
      isMaintenanceMode: false,
      defaultTheme: 'Light',
      defaultColor: 'Gold',
      pageSize: 9,
      taxRate: 0.15,
      taxInclusive: true,
    },
    site: {
      name: 'Essential Vital',
      description:
        'Discover premium, science-backed supplements designed to support your health and wellness goals. Shop natural, high-quality vitamins, minerals, and herbal formulas for energy, immunity, and overall well-being.',
      keywords: 'supplements, vitamins, minerals, health, wellness, Saudi Arabia',
      url: 'https://www.essentialvital.com',
      logo: '/icons/EV_org-sky.svg',
      slogan: 'Spend less, enjoy more.',
      author: 'Essential Vital',
      copyright: '2025, Essential Vital. All rights reserved.',
      email: 'contact@EssentialVital.com',
      address: 'King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia',
      phone: '+966500000000',
    },
    availableLanguages: i18n.locales.map((locale) => ({
      code: locale.code,
      name: locale.name,
    })),
    defaultLanguage: 'en-US',
    carousels: [
      {
        title: 'New Arrivals',
        buttonCaption: 'Shop Now',
        image: '/images/p11-1.jpg',
        url: '/search?tag=new-arrival',
      },
      {
        title: 'Featured Supplements',
        buttonCaption: 'Shop Now',
        image: '/images/p13-1.jpg',
        url: '/search?tag=featured',
      },
      {
        title: 'Best Sellers',
        buttonCaption: 'See More',
        image: '/images/p15-1.jpg',
        url: '/search?tag=best-seller',
      },
    ],
    availableCurrencies: [
      {
        name: 'Saudi Riyal',
        code: 'SAR',
        symbol: 'ر.س',
        convertRate: 1,
        locale: 'en-US',
        decimals: 2,
        isBase: true,
      },
      {
        name: 'United States Dollar',
        code: 'USD',
        symbol: '$',
        convertRate: 0.2667,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
      {
        name: 'Euro',
        code: 'EUR',
        symbol: '€',
        convertRate: 0.245,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
      {
        name: 'UAE Dirham',
        code: 'AED',
        symbol: 'AED',
        convertRate: 0.979,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
    ],
    defaultCurrency: 'SAR',
    availablePaymentMethods: [
      { name: 'Moyasar' },
      { name: 'Cash On Delivery' },
    ],
    defaultPaymentMethod: 'Moyasar',
    availableDeliveryDates: [
      {
        name: 'Tomorrow',
        daysToDeliver: 1,
        shippingPrice: 12.9,
        freeShippingMinPrice: 0,
      },
      {
        name: 'Next 3 Days',
        daysToDeliver: 3,
        shippingPrice: 6.9,
        freeShippingMinPrice: 0,
      },
      {
        name: 'Next 5 Days',
        daysToDeliver: 5,
        shippingPrice: 4.9,
        freeShippingMinPrice: 35,
      },
    ],
    defaultDeliveryDate: 'Next 5 Days',
  },
]

const products: IProductInput[] = [
  {
    name: 'HDH Whitening Cream 75ml',
    slug: slugify('HDH Whitening Cream 75ml'),
    category: 'BEAUTY',
    images: ['/images/HDH-wonder-nobg.png', '/images/HDH-wonder-2.JPG'],
    brand: 'HDH',
    description:
      'A lightweight brightening face cream formulated to hydrate and even skin tone for a radiant, healthy-looking complexion. 75ml.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'return_and_refund',
    price: 59,
    listPrice: 79,
    countInStock: 120,
    lowStockThreshold: 10,
    weight: 0.12,
    expiryDate: normalizeExpiryDate('2028-06-30'),
    tags: ['new-arrival', 'featured'],
    sizes: [],
    colors: [],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'HDH Cleanser',
    slug: slugify('HDH Cleanser'),
    category: 'BEAUTY',
    images: ['/images/HDH-Cleanser-nobg.png', '/images/HDH-Cleanser-2.JPG'],
    brand: 'HDH',
    description:
      'A gentle daily facial cleanser that removes impurities, excess oil and makeup without stripping the skin barrier.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'return_and_refund',
    price: 45,
    listPrice: 59,
    countInStock: 90,
    lowStockThreshold: 10,
    weight: 0.15,
    expiryDate: normalizeExpiryDate('2028-09-30'),
    tags: ['new-arrival'],
    sizes: [],
    colors: [],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'HDH Repair',
    slug: slugify('HDH Repair'),
    category: 'BEAUTY',
    images: ['/images/HDH-repair-nobg.png', '/images/HDH-repair-2.JPG'],
    brand: 'HDH',
    description:
      'A restorative skincare treatment designed to soothe, nourish and support the skin barrier for a smoother, healthier appearance.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'return_and_refund',
    price: 65,
    listPrice: 85,
    countInStock: 75,
    lowStockThreshold: 10,
    weight: 0.15,
    expiryDate: normalizeExpiryDate('2028-12-31'),
    tags: ['featured'],
    sizes: [],
    colors: [],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'Essential Vital Omega-3 Fish Oil 1000mg',
    slug: slugify('Essential Vital Omega-3 Fish Oil 1000mg'),
    category: 'Supplements',
    images: ['/images/p13-1.jpg', '/images/p13-2.jpg'],
    brand: 'Essential Vital',
    description:
      'Molecularly distilled omega-3 with EPA and DHA to support heart and brain health. Softgels.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'return_and_refund',
    price: 89,
    listPrice: 109,
    countInStock: 90,
    lowStockThreshold: 8,
    weight: 0.2,
    expiryDate: normalizeExpiryDate('2028-09-30'),
    tags: ['new-arrival'],
    sizes: ['90', '180'],
    colors: [],
    variants: [
      {
        id: 'omega3-90',
        sku: 'EV-OMEGA3-90',
        size: '90',
        color: '',
        price: 89,
        listPrice: 109,
        countInStock: 60,
        image: '/images/p13-1.jpg',
        barcode: '6281000000035',
        weight: 0.17,
        isDefault: true,
      },
      {
        id: 'omega3-180',
        sku: 'EV-OMEGA3-180',
        size: '180',
        color: '',
        price: 149,
        listPrice: 189,
        countInStock: 30,
        image: '/images/p13-2.jpg',
        barcode: '6281000000042',
        weight: 0.3,
        isDefault: false,
      },
    ],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'Essential Vital Magnesium Glycinate',
    slug: slugify('Essential Vital Magnesium Glycinate'),
    category: 'Minerals',
    images: ['/images/p14-1.jpg', '/images/p14-2.jpg'],
    brand: 'Essential Vital',
    description:
      'Highly absorbable magnesium glycinate for muscle, nerve and sleep support. Sealed bottles are final sale once opened.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'final_sale',
    price: 69,
    listPrice: 89,
    countInStock: 75,
    lowStockThreshold: 8,
    weight: 0.15,
    expiryDate: normalizeExpiryDate('2028-12-31'),
    tags: ['featured'],
    sizes: ['60', '120'],
    colors: [],
    variants: [
      {
        id: 'mag-60',
        sku: 'EV-MAG-60',
        size: '60',
        color: '',
        price: 69,
        listPrice: 89,
        countInStock: 50,
        image: '/images/p14-1.jpg',
        barcode: '6281000000059',
        weight: 0.12,
        isDefault: true,
      },
      {
        id: 'mag-120',
        sku: 'EV-MAG-120',
        size: '120',
        color: '',
        price: 119,
        listPrice: 149,
        countInStock: 25,
        image: '/images/p14-2.jpg',
        barcode: '6281000000066',
        weight: 0.22,
        isDefault: false,
      },
    ],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'Essential Vital Multivitamin Gummies',
    slug: slugify('Essential Vital Multivitamin Gummies'),
    category: 'Vitamins',
    images: ['/images/p15-1.jpg', '/images/p15-2.jpg'],
    brand: 'Essential Vital',
    description:
      'Mixed-berry multivitamin gummies with 12 essential vitamins. Refund-only if the seal is unbroken.',
    isPublished: true,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'refund_only',
    price: 49,
    listPrice: 65,
    countInStock: 50,
    lowStockThreshold: 6,
    weight: 0.18,
    expiryDate: normalizeExpiryDate('2028-03-31'),
    tags: ['todays-deal'],
    sizes: ['30', '60'],
    colors: [],
    variants: [
      {
        id: 'multi-30',
        sku: 'EV-MULTI-30',
        size: '30',
        color: '',
        price: 49,
        listPrice: 65,
        countInStock: 30,
        image: '/images/p15-1.jpg',
        barcode: '6281000000073',
        weight: 0.14,
        isDefault: true,
      },
      {
        id: 'multi-60',
        sku: 'EV-MULTI-60',
        size: '60',
        color: '',
        price: 85,
        listPrice: 110,
        countInStock: 20,
        image: '/images/p15-2.jpg',
        barcode: '6281000000080',
        weight: 0.24,
        isDefault: false,
      },
    ],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
  {
    name: 'Essential Vital Gift Card',
    slug: slugify('Essential Vital Gift Card'),
    category: 'Gift Cards',
    images: ['/images/p16-1.jpg'],
    brand: 'Essential Vital',
    description:
      'A digital gift card delivered by email. Not taxable and non-returnable.',
    isPublished: true,
    taxCategory: 'O',
    exemptionReasonCode: 'GIFT-CARD',
    returnPolicy: 'final_sale',
    price: 100,
    listPrice: 100,
    countInStock: 999,
    lowStockThreshold: 0,
    weight: 0.01,
    expiryDate: null,
    tags: ['featured'],
    sizes: [],
    colors: [],
    avgRating: 0,
    numReviews: 0,
    ratingDistribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 0 },
      { rating: 5, count: 0 },
    ],
    reviews: [],
    numSales: 0,
  },
]

const users: IUserInput[] = [
  {
    name: 'Store Owner',
    email: 'admin@essentialvital.com',
    password: '$2b$12$ZQv0FUpGS.f8m8Hh6uH9suLlmlUUoOsjlZwpkSKf86eX34Qug6PHO',
    role: 'admin',
    emailVerified: new Date('2025-01-01T00:00:00.000Z'),
    verificationToken: null,
    verificationTokenExpires: null,
    paymentMethod: 'Cash On Delivery',
    address: {
      fullName: 'Store Owner',
      street: 'King Fahd Road',
      city: 'Riyadh',
      province: 'Riyadh',
      postalCode: '12211',
      country: 'SA',
      phone: '+966500000001',
    },
  },
]

const webPages: IWebPageInput[] = [
  {
    title: 'About Us',
    slug: 'about-us',
    content: `Welcome to **Essential Vital**, your trusted destination for premium, science-backed supplements. Our mission is to support your health and wellness goals with natural, high-quality vitamins, minerals, and herbal formulas.

At **Essential Vital**, we prioritise customer satisfaction and quality. Our team curates a diverse selection of products for energy, immunity, and overall well-being, with fast shipping, secure payments, and responsive customer support.

Thank you for choosing **Essential Vital** — we look forward to being part of your wellness journey.`,
    isPublished: true,
  },
  {
    title: 'Contact Us',
    slug: 'contact-us',
    content: `We are here to help. If you have any questions, concerns, or feedback, please reach out.

**Customer Support**
- Email: contact@EssentialVital.com
- Phone: +966500000000
- Live chat available on our website.

**Head Office**
- Address: King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia
- Phone: +966500000000

We look forward to assisting you. Your satisfaction is our priority.`,
    isPublished: true,
  },
  {
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    content: `**Effective Date:** January 1, 2025

## 1. Who We Are

Essential Vital ("we", "us", or "our") operates the website and e-commerce platform at https://www.essentialvital.com. We are the data controller responsible for your personal information.

**Contact:** contact@EssentialVital.com — King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia

## 2. Information We Collect

We collect identity, contact, financial, transaction, technical, usage, and marketing data as needed to process orders and provide support.

## 3. How We Use Your Information

We use your data to process orders and payments, comply with tax and consumer-protection laws, detect fraud, and improve our service, with consent for marketing.

## 4. Cookies

We use strictly necessary, analytics, marketing, and preference cookies. Manage preferences via the cookie banner or browser settings.

## 5. Sharing

We share data with payment processors, delivery partners, email providers, and cloud infrastructure only as needed. We do not sell personal information.

## 6. Retention

Account data is kept while active plus 3 years; order records 7 years for tax compliance; marketing consent until withdrawn.

## 7. Your Rights

Contact contact@EssentialVital.com to access, correct, or delete your data. We respond within 30 days.

## 8. Security

HTTPS, tokenised payments, bcrypt password hashing, and regular security reviews.`,
    isPublished: true,
  },
  {
    title: 'Conditions of Use',
    slug: 'conditions-of-use',
    content: `By using the Essential Vital website and placing orders, you agree to these conditions of use.

## 1. Accounts

You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account.

## 2. Orders and Pricing

All prices are in Saudi Riyal (SAR) unless stated otherwise and include applicable VAT. We reserve the right to cancel orders in cases of pricing errors or suspected fraud.

## 3. Product Information

We make every effort to display product information accurately. Colours and images may vary slightly from the actual product.

## 4. Limitation of Liability

Essential Vital is not liable for indirect or consequential damages arising from use of the site or products, to the extent permitted by law.

## 5. Governing Law

These conditions are governed by the laws of the Kingdom of Saudi Arabia.

Contact: contact@EssentialVital.com`,
    isPublished: true,
  },
  {
    title: 'Returns Policy',
    slug: 'returns-policy',
    content: `## Returns and Refunds

We want you to be happy with your purchase. If you are not satisfied, you may request a return within the applicable window.

## Eligible Items

- Unopened products in original packaging within 14 days of delivery.
- Defective or damaged items reported within 7 days of delivery.

## Non-Returnable Items

- Opened or used supplements (for health and safety reasons) are final sale.
- Gift cards are non-returnable and non-refundable.

## Refunds

Approved refunds are issued to the original payment method. Processing times depend on the payment provider.

## How to Return

Contact contact@EssentialVital.com with your order number and reason. Our team will guide you through the process.

Essential Vital — contact@EssentialVital.com`,
    isPublished: true,
  },
  {
    title: 'Shipping',
    slug: 'shipping',
    content: `## Shipping Policy

## Delivery Areas

We deliver across the Kingdom of Saudi Arabia. Delivery times depend on the selected shipping option at checkout.

## Shipping Options

- Tomorrow: 1 business day.
- Next 3 Days: 3 business days.
- Next 5 Days: 5 business days (free shipping on orders above 35 SAR).

## Shipping Costs

Shipping costs are calculated at checkout based on the selected delivery option and destination.

## Order Tracking

Once your order ships, you will receive a tracking number by email.

## Contact

For shipping inquiries: contact@EssentialVital.com`,
    isPublished: true,
  },
]

export const productionAdminTemplate: IUserInput = {
  name: 'TODO: admin name',
  email: 'TODO: admin@example.com',
  password: 'REPLACE_WITH_A_BCRYPT_HASH',
  role: 'admin',
  emailVerified: null,
  paymentMethod: 'Cash On Delivery',
  address: {
    fullName: 'TODO: admin full name',
    street: 'TODO: street',
    city: 'Riyadh',
    province: 'Riyadh',
    postalCode: '12211',
    country: 'SA',
    phone: '+9665XXXXXXXX',
  },
}

export const productionProductTemplate: IProductInput = {
  name: 'TODO: product name',
  slug: 'TODO-product-slug',
  category: 'TODO: category',
  images: ['TODO: /images/product-primary.jpg'],
  brand: 'TODO: brand',
  description: 'TODO: product description',
  isPublished: false,
  taxCategory: 'S',
  exemptionReasonCode: undefined,
  returnPolicy: 'return_and_refund',
  price: 0,
  listPrice: 0,
  countInStock: 0,
  lowStockThreshold: 5,
  weight: 0,
  expiryDate: null,
  tags: [],
  sizes: ['M'],
  colors: [],
  variants: [
    {
      id: 'TODO-variant-id',
      sku: 'TODO-SKU',
      size: 'M',
      color: '',
      price: 0,
      listPrice: 0,
      countInStock: 0,
      image: 'TODO: /images/product-primary.jpg',
      barcode: '',
      weight: 0,
      isDefault: true,
    },
  ],
  avgRating: 0,
  numReviews: 0,
  ratingDistribution: [
    { rating: 1, count: 0 },
    { rating: 2, count: 0 },
    { rating: 3, count: 0 },
    { rating: 4, count: 0 },
    { rating: 5, count: 0 },
  ],
  reviews: [],
  numSales: 0,
}

export const productionWebPageTemplate: IWebPageInput = {
  title: 'TODO: page title',
  slug: 'TODO-page-slug',
  content: 'TODO: page content (Markdown is supported)',
  isPublished: true,
}

export const productionData: Data = {
  settings,
  users,
  products,
  reviews: [],
  webPages,
  headerMenus: [],
  carousels: [],
}

const PLACEHOLDER_PATTERN = /TODO:|REPLACE_WITH|CHANGEME/i
const BCRYPT_PATTERN = /^\$2[aby]\$\d{2}\$/

function collectPlaceholders(
  value: unknown,
  path: string,
  found: string[]
): void {
  if (typeof value === 'string') {
    if (PLACEHOLDER_PATTERN.test(value)) found.push(path)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectPlaceholders(entry, `${path}[${index}]`, found)
    )
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      collectPlaceholders(entry, `${path}.${key}`, found)
    }
  }
}

export function validateProductionData(data: Data = productionData): string[] {
  const problems: string[] = []

  collectPlaceholders(data, 'productionData', problems)

  if (data.settings.length !== 1) {
    problems.push('settings must contain exactly one store configuration')
  }

  const setting = data.settings[0]
  if (setting) {
    if (!setting.availableCurrencies.some((currency) => currency.isBase))
      problems.push('settings.availableCurrencies needs one base currency')
    if (
      !setting.availableCurrencies.some(
        (currency) => currency.code === setting.defaultCurrency
      )
    )
      problems.push('settings.defaultCurrency is not in availableCurrencies')
    if (
      !setting.availableLanguages.some(
        (language) => language.code === setting.defaultLanguage
      )
    )
      problems.push('settings.defaultLanguage is not in availableLanguages')
    if (
      !setting.availablePaymentMethods.some(
        (method) => method.name === setting.defaultPaymentMethod
      )
    )
      problems.push('settings.defaultPaymentMethod is not enabled')
    if (
      !setting.availableDeliveryDates.some(
        (date) => date.name === setting.defaultDeliveryDate
      )
    )
      problems.push('settings.defaultDeliveryDate is not available')
    if (setting.carousels.length === 0)
      problems.push('settings.carousels needs at least one slide')
  }

  if (!data.users.some((user) => user.role === 'admin'))
    problems.push('users needs at least one admin account')

  const seenEmails = new Set<string>()
  for (const [index, user] of data.users.entries()) {
    const label = `users[${index}]`
    const email = user.email.trim().toLowerCase()
    if (seenEmails.has(email)) problems.push(`${label}.email is duplicated`)
    seenEmails.add(email)
    if (!BCRYPT_PATTERN.test(user.password))
      problems.push(`${label}.password must be a bcrypt hash`)
    if (user.role === 'admin' && !user.emailVerified)
      problems.push(`${label}.emailVerified must be set for an admin`)
    if (!normalizeSaudiPhone(user.address.phone))
      problems.push(`${label}.address.phone must be a Saudi mobile number`)
  }

  if (data.products.length === 0)
    problems.push('products needs at least one real product')

  const seenSlugs = new Set<string>()
  const seenSkus = new Set<string>()
  for (const [index, product] of data.products.entries()) {
    const label = `products[${index}]`
    if (seenSlugs.has(product.slug))
      problems.push(`${label}.slug is duplicated`)
    seenSlugs.add(product.slug)
    if (product.images.length === 0)
      problems.push(`${label}.images needs at least one image`)
    if (product.price <= 0)
      problems.push(`${label}.price must be greater than zero`)
    if (product.variants?.length) {
      const defaults = product.variants.filter((variant) => variant.isDefault)
      if (defaults.length !== 1)
        problems.push(`${label}.variants needs exactly one default variant`)
      for (const variant of product.variants) {
        if (seenSkus.has(variant.sku))
          problems.push(`${label}.variants has a duplicate SKU: ${variant.sku}`)
        seenSkus.add(variant.sku)
        if (variant.price <= 0)
          problems.push(
            `${label}.variants[${variant.sku}].price must be greater than zero`
          )
      }
    }
  }

  const seenPageSlugs = new Set<string>()
  for (const [index, page] of data.webPages.entries()) {
    if (seenPageSlugs.has(page.slug))
      problems.push(`webPages[${index}].slug is duplicated`)
    seenPageSlugs.add(page.slug)
  }

  return problems
}

export function assertProductionDataReady(data: Data = productionData): void {
  const problems = validateProductionData(data)
  if (problems.length > 0) {
    throw new Error(
      `Production seed data is not ready:\n- ${problems.join('\n- ')}`
    )
  }
}

export default productionData