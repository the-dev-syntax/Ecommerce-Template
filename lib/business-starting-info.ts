/**
 * Business customization source for the production seed.
 *
 * Change the values in this file and re-run the production seed/sync to
 * customize the storefront, emails, legal pages, users, and homepage slides.
 *
 * `users[].password` accepts either a bcrypt hash or a plaintext password;
 * `real-production-data.ts` hashes plaintext values before seeding. Keep this
 * file private because it contains the initial account credentials.
 */
export const businessStartingInfo = {
  identity: {
    publicNameEn: 'Naqaa Elseha Pharmacy',
    publicNameAr: 'صيدلية نقاء الصحة',
    legalNameEn: 'Naqaa Elseha Pharmacy',
    legalNameAr: 'صيدلية نقاء الصحة',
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
    logo: '/images/naqaa/logo/hdh-logo-blue-no-background.svg',
    favicon: '/favicon.ico',
    primaryColor: '#0ea5e9',
    accentColor: '#159105',
    fontFamily: 'cairo',
  },
  socialLinks: [
    { name: 'Instagram', url: 'https://www.instagram.com/hdhskincare/' },
    { name: 'X', url: 'https://www.x.com/hdhskincare/' },
    { name: 'WhatsApp', url: 'https://wa.me/966545082773' },
  ],
  copy: {
    description:
      'Discover dermatologist-inspired skincare and trusted pharmacy essentials from Naqaa Elseha Pharmacy. Shop HDH Derma and curated health, beauty and personal care products with fast delivery across Saudi Arabia.',
    keywords:
      'Naqaa Elseha Pharmacy, HDH Derma, skincare, pharmacy, health care, beauty, personal care, Saudi Arabia',
    slogan: 'Healthy skin, trusted pharmacy care.',
    copyright: '2026, Naqaa Elseha Pharmacy. All rights reserved.',
  },
  commerce: {
    cashOnDelivery: false,
    paymentMethods: [{ name: 'Moyasar' }],
    defaultPaymentMethod: 'Moyasar',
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
  users: [
    {
      name: 'admin',
      email: 'almohamady7200@gmail.com',
      password: '$2b$12$JxW2121LKB1hKmNjwmGavukx/IzVL2fUgHLygpEHx0TsLCK/99kqK',
      role: 'admin',
      phone: '+966541938377',
    },
    {
      name: 'HDHcontact',
      email: 'contact@hdhderma.com',
      password: '$2b$12$R5JY.IE0S1xWtlMBBr4/j.Qq6kW2o0q3g6fAyenQTnmXgIeKQRHFK',
      role: 'user',
      phone: '+966555555555',
    },
    {
      name: 'pharmacy',
      email: 'niqa.pharmacy2017@gmail.com',
      password: '$2b$12$f2lDBOFT0cNhv9Hr6CvyDe2ohTNous/Tz4EJvvZRQgOOT080k6lXS',
      role: 'user',
      phone: '+966545082773',
    },
  ],
} as const

export default businessStartingInfo
