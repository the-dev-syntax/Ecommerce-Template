import type { ISettingInput } from '@/types'
import { i18n } from '@/i18n-config'
import { businessStartingInfo as info } from '@/lib/business-starting-info'

export const defaultSettings: ISettingInput[] = [
      {
      market: 'SA',
      brand: {
        logoDark: info.branding.logoOnDark,
        favicon: info.branding.favicon,
        emailLogo: info.branding.logo,
        primaryColor: info.branding.primaryColor,
        accentColor: info.branding.accentColor,
        fontFamily: info.branding.fontFamily,
        socialLinks: info.socialLinks.map((link) => ({ ...link })),
      },
      seo: {
        titleTemplate: `%s | ${info.identity.publicNameEn}`,
        defaultDescription: info.copy.seoDescription,
        ogImage: '/opengraph-image.png',
        twitterHandle: '',
      },
      features: {
        reviews: info.features.reviews,
        browsingHistory: info.features.browsingHistory,
        cashOnDelivery: info.features.cashOnDelivery,
      },
      navigation: {
        header: info.navigation.header.map((link) => ({ ...link })),
        footer: info.navigation.footer.map((group) => ({
          ...group,
          links: group.links.map((link) => ({ ...link })),
        })),
      },
      email: {
        senderName: info.identity.publicNameEn,
        senderEmail: info.contact.email,
        replyTo: info.contact.email,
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
        legalNameEn: info.identity.legalNameEn,
        legalNameAr: info.identity.legalNameAr,
        vatNumber: info.legal.vatNumber,
        crNumber: info.legal.crNumber,
        nationalAddress: info.legal.nationalAddress,
        street: info.legal.street,
        buildingNumber: info.legal.buildingNumber,
        citySubdivision: info.legal.citySubdivision,
        city: info.legal.city,
        postalCode: info.legal.postalCode,
        country: info.legal.country,
        email: info.contact.email,
        phone: info.contact.phone,
      },
      invoice: {
        prefix: info.commerce.invoice.prefix,
        sequenceLength: info.commerce.invoice.sequenceLength,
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
        name: info.identity.publicNameEn,
        description: info.copy.description,
        keywords: info.copy.keywords,
        url: info.identity.domain,
        logo: info.branding.logo,
        slogan: info.copy.slogan,
        author: info.identity.publicNameEn,
        copyright: info.copy.copyright,
        email: info.contact.email,
        address: info.contact.addressEn,
        phone: info.contact.phone,
      },
      carousels: info.carousel.map((slide) => ({ ...slide })),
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
      availablePaymentMethods: info.commerce.paymentMethods.map((method) => ({
        ...method,
      })),
      defaultPaymentMethod: info.commerce.defaultPaymentMethod,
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
