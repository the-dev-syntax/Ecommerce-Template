import { ISettingInput } from '@/types'
import { Document, Model, model, models, Schema } from 'mongoose'

import { businessStartingInfo as info } from '@/lib/business-starting-info'

export interface ISetting extends Omit<Document, '_id'>, ISettingInput {
  _id: string
  createdAt: Date
  updatedAt: Date
}

const settingSchema = new Schema<ISetting>(
  {
    market: {
      type: String,
      enum: ['SA', 'US', 'CA'],
      required: true,
      default: 'SA',
    },
    brand: {
      logoDark: { type: String, default: info.branding.logoOnDark },
      favicon: { type: String, default: info.branding.favicon },
      emailLogo: { type: String, default: info.branding.logo },
      primaryColor: { type: String, default: info.branding.primaryColor },
      accentColor: { type: String, default: info.branding.accentColor },
      fontFamily: { type: String, default: info.branding.fontFamily },
      socialLinks: [
        {
          _id: false,
          name: { type: String, required: true },
          url: { type: String, required: true },
        },
      ],
    },
    seo: {
      titleTemplate: {
        type: String,
        default: `%s | ${info.identity.publicNameEn}`,
      },
      defaultDescription: { type: String, default: info.copy.seoDescription },
      ogImage: { type: String, default: '/og-preview.jpg' },
      twitterHandle: { type: String, default: '' },
    },
    features: {
      reviews: { type: Boolean, required: true, default: info.features.reviews },
      browsingHistory: {
        type: Boolean,
        required: true,
        default: info.features.browsingHistory,
      },
      cashOnDelivery: {
        type: Boolean,
        required: true,
        default: info.features.cashOnDelivery,
      },
    },
    navigation: {
      header: [
        {
          _id: false,
          name: { type: String, required: true },
          href: { type: String, required: true },
        },
      ],
      footer: [
        {
          _id: false,
          title: { type: String, required: true },
          links: [
            {
              _id: false,
              name: { type: String, required: true },
              href: { type: String, required: true },
            },
          ],
        },
      ],
    },
    email: {
      senderName: { type: String, default: info.identity.publicNameEn },
      senderEmail: { type: String, default: info.contact.email },
      replyTo: { type: String, default: info.contact.email },
    },
    emailTemplates: {
      receipt: {
        subject: { type: String, default: 'Order Confirmation' },
        heading: { type: String, default: 'Thank you for your order' },
        intro: { type: String, default: '' },
        footer: { type: String, default: '' },
      },
      review: {
        subject: { type: String, default: 'Review your order items' },
        heading: { type: String, default: 'How was your order?' },
        intro: { type: String, default: '' },
        footer: { type: String, default: '' },
      },
      reset: {
        subject: { type: String, default: 'Reset your password' },
        heading: { type: String, default: 'Reset your password' },
        intro: { type: String, default: '' },
        footer: { type: String, default: '' },
      },
      verification: {
        subject: {
          type: String,
          default: '{token} - Verify your email address',
        },
        heading: { type: String, default: 'Verify your email address' },
        intro: { type: String, default: '' },
        footer: { type: String, default: '' },
      },
    },
    seller: {
      legalNameEn: {
        type: String,
        required: true,
        default: info.identity.legalNameEn,
      },
      legalNameAr: {
        type: String,
        required: true,
        default: info.identity.legalNameAr,
      },
      vatNumber: {
        type: String,
        required: true,
        default: info.legal.vatNumber,
      },
      crNumber: { type: String, default: info.legal.crNumber },
      nationalAddress: { type: String, default: info.legal.nationalAddress },
      street: { type: String, required: true, default: info.legal.street },
      buildingNumber: {
        type: String,
        required: true,
        default: info.legal.buildingNumber,
      },
      citySubdivision: {
        type: String,
        required: true,
        default: info.legal.citySubdivision,
      },
      city: { type: String, required: true, default: info.legal.city },
      postalCode: { type: String, required: true, default: info.legal.postalCode },
      country: { type: String, required: true, default: info.legal.country },
      email: { type: String, default: info.contact.email },
      phone: { type: String, default: info.contact.phone },
    },
    invoice: {
      prefix: {
        type: String,
        required: true,
        default: info.commerce.invoice.prefix,
      },
      sequenceLength: {
        type: Number,
        required: true,
        default: info.commerce.invoice.sequenceLength,
      },
    },
    common: {
      pageSize: { type: Number, required: true, default: 9 },
      isMaintenanceMode: { type: Boolean, required: true, default: false },
      freeShippingMinPrice: { type: Number, required: true, default: 0 },
      taxRate: { type: Number, required: true, default: 0.15 },
      taxInclusive: { type: Boolean, required: true, default: true },
      defaultTheme: { type: String, required: true, default: 'light' },
      defaultColor: { type: String, required: true, default: 'gold' },
    },
    site: {
      name: { type: String, required: true },
      url: { type: String, required: true },
      logo: { type: String, required: true },
      slogan: { type: String, required: true },
      description: { type: String, required: true },
      keywords: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
      author: { type: String, required: true },
      copyright: { type: String, required: true },
      address: { type: String, required: true },
    },
    carousels: [
      {
        title: {
          type: String,
          required: true,
        },
        url: {
          type: String,
          required: true,
          unique: true,
        },
        image: {
          type: String,
          required: true,
        },
        buttonCaption: {
          type: String,
          required: true,
        },
      },
    ],
    availableLanguages: [
      {
        name: {
          type: String,
          required: true,
          set: (value: string) => Buffer.from(value).toString('utf8'),
        },
        code: { type: String, required: true },
      },
    ],
    defaultLanguage: { type: String, required: true },
    availableCurrencies: [
      {
        name: {
          type: String,
          required: true,
          set: (value: string) => Buffer.from(value).toString('utf8'),
        },
        code: { type: String, required: true },
        convertRate: { type: Number, required: true },
        locale: { type: String, default: 'en-US' },
        decimals: { type: Number, default: 2, min: 0, max: 4 },
        isBase: { type: Boolean, default: false },
        symbol: {
          type: String,
          required: true,
          set: (value: string) => Buffer.from(value).toString('utf8'),
        },
      },
    ],
    defaultCurrency: { type: String, required: true },
    availablePaymentMethods: [
      {
        name: { type: String, required: true },
      },
    ],
    defaultPaymentMethod: { type: String, required: true },
    availableDeliveryDates: [
      {
        name: { type: String, required: true },
        daysToDeliver: { type: Number, required: true },
        shippingPrice: { type: Number, required: true },
        freeShippingMinPrice: { type: Number, required: true },
      },
    ],
    defaultDeliveryDate: { type: String, required: true },
  },
  {
    timestamps: true,
  }
)

const Setting =
  (models.Setting as Model<ISetting>) ||
  model<ISetting>('Setting', settingSchema)

export default Setting