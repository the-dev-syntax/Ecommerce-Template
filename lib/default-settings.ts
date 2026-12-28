import type { ISettingInput } from '@/types'
import { i18n } from '@/i18n-config'

export const defaultSettings: ISettingInput[] = [
      {
      market: 'SA',
      brand: {
        logoDark: '/images/naqaa/logo/hdh-logo-blue-no-background.svg',
        favicon: '/favicon.ico',
        emailLogo: '/images/naqaa/logo/hdh-logo-blue-no-background.svg',
        primaryColor: '#0ea5e9',
        accentColor: '#159105',
        fontFamily: 'cairo',
        socialLinks: [
          { name: 'Instagram', url: 'https://www.instagram.com/hdhskincare/' },
          { name: 'X', url: 'https://www.x.com/hdhskincare/' },
          { name: 'WhatsApp', url: 'https://wa.me/966545082773' },
        ],
      },
      seo: {
        titleTemplate: '%s | Naqaa Elseha Pharmacy',
        defaultDescription:
          'Discover dermatologist-inspired skincare and trusted pharmacy essentials from Naqaa Elseha Pharmacy.',
        ogImage: '/opengraph-image.png',
        twitterHandle: '',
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
      email: {
        senderName: 'Naqaa Elseha Pharmacy',
        senderEmail: 'contact@hdhderma.com',
        replyTo: 'contact@hdhderma.com',
      },
      emailTemplates: {
        receipt: {
          subject: 'Order Confirmation',
          heading: 'Thank you for your order',
          intro:
            'We have received your order and will notify you when it ships.',
          footer: 'Thank you for shopping with us.',
        },
        review: {
          subject: 'Review your order items',
          heading: 'How was your order?',
          intro:
            'Tell us what you think about the products you received.',
          footer: 'Your feedback helps other customers.',
        },
        reset: {
          subject: 'Reset your password',
          heading: 'Reset your password',
          intro:
            'We received a request to reset your password. Use the button below to choose a new one.',
          footer: 'If you did not request this, you can safely ignore this email.',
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
        legalNameEn: 'Naqaa Elseha Pharmacy',
        legalNameAr: 'صيدلية نقاء الصحة',
        vatNumber: '310161142300003',
        crNumber: '1185102259',
        nationalAddress: 'RFKB4744',
        street: 'Prince Bandar ibn Abdulaziz Road',
        buildingNumber: '1234',
        citySubdivision: 'Khalij District',
        city: 'Riyadh',
        postalCode: '12211',
        country: 'SA',
        email: 'contact@hdhderma.com',
        phone: '+966545082773',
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
        name: 'Naqaa Elseha Pharmacy',
        description:
          'Discover dermatologist-inspired skincare and trusted pharmacy essentials from Naqaa Elseha Pharmacy. Shop HDH Derma and curated health, beauty and personal care products with fast delivery across Saudi Arabia.',
        keywords:
          'Naqaa Elseha Pharmacy, HDH Derma, skincare, pharmacy, health care, beauty, personal care, Saudi Arabia',
        url: 'https://www.hdhderma.com',
        logo: '/images/naqaa/logo/hdh-logo-blue-no-background.svg',
        slogan: 'Healthy skin, trusted pharmacy care.',
        author: 'Naqaa Elseha Pharmacy',
        copyright: '2026, Naqaa Elseha Pharmacy. All rights reserved.',
        email: 'contact@hdhderma.com',
        address:
          'Prince Bandar ibn Abdulaziz Road, Khalij District, East Riyadh, Saudi Arabia',
        phone: '+966545082773',
      },
      carousels: [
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
      availableLanguages: i18n.locales.map((locale: { code: string; name: string }) => ({
        code: locale.code,
        name: locale.name,
      })),
      defaultLanguage: 'en-US',
      // SAR is the base currency; product prices are stored in SAR and the
      // other rates convert one SAR into the listed currency.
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
      availablePaymentMethods: [{ name: 'Moyasar' }],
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

export const defaultSetting = defaultSettings[0]
