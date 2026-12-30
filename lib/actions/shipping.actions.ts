'use server'

import { auth } from '@/auth'
import { requireAdmin } from '@/lib/access'
import { connectToDatabase } from '@/lib/db'
import ShippingRate from '@/lib/db/models/shipping-rate.model'
import { ShippingRateSchema, ShippingRateUpdateSchema } from '@/lib/validator'
import type { IShippingRate, IShippingRateUpdate } from '@/types'
import { formatError } from '@/lib/utils'
import { revalidateAllLocales } from '@/lib/utils-serverOnly'
import { clearShippingRatesCache } from '@/lib/shipping/rates'
import { logAdminAudit } from '@/lib/audit'
import { actionMessage } from '../action-message'

export async function getShippingRatesAdmin() {
  requireAdmin(await auth())
  await connectToDatabase()
  const rates = await ShippingRate.find().sort({ priority: -1 }).lean()
  return JSON.parse(JSON.stringify(rates)) as IShippingRateUpdate[]
}

export async function upsertShippingRate(input: IShippingRate & { _id?: string }) {
  try {
    const session = await auth()
    requireAdmin(session)
    await connectToDatabase()

    const parsed = input._id
      ? ShippingRateUpdateSchema.parse(input)
      : ShippingRateSchema.parse(input)

    // Two identical service/area rows create duplicate checkout options and
    // make the persisted delivery index ambiguous.
    const duplicate = await ShippingRate.findOne({
      ...(input._id ? { _id: { $ne: input._id } } : {}),
      country: parsed.country,
      region: parsed.region,
      city: parsed.city,
      carrier: parsed.carrier,
      serviceName: parsed.serviceName,
    }).collation({ locale: 'en', strength: 2 })
    if (duplicate) {
      return {
        success: false,
        message:
          await actionMessage('action_RateExists'),
      }
    }

    let rateId = input._id ?? ''
    let before: unknown
    if (input._id) {
      const { _id, ...values } = parsed as IShippingRateUpdate
      before = await ShippingRate.findById(_id).lean()
      await ShippingRate.findByIdAndUpdate(_id, values)
    } else {
      const created = await ShippingRate.create(parsed)
      rateId = String(created._id)
    }
    await logAdminAudit({
      actor: session?.user,
      action: input._id ? 'shipping_rate.update' : 'shipping_rate.create',
      entityType: 'ShippingRate',
      entityId: rateId,
      before,
      after: parsed,
    })
    clearShippingRatesCache()
    await revalidateAllLocales('/admin/shipping')
    await revalidateAllLocales('/checkout')
    return { success: true, message: await actionMessage('action_ShippingRateSaved') }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function deleteShippingRate(id: string) {
  try {
    const session = await auth()
    requireAdmin(session)
    await connectToDatabase()
    const deleted = await ShippingRate.findByIdAndDelete(id)
    await logAdminAudit({
      actor: session?.user,
      action: 'shipping_rate.delete',
      entityType: 'ShippingRate',
      entityId: id,
      before: deleted
        ? {
            zoneName: deleted.zoneName,
            city: deleted.city,
            carrier: deleted.carrier,
            serviceName: deleted.serviceName,
            baseRate: deleted.baseRate,
          }
        : undefined,
    })
    clearShippingRatesCache()
    await revalidateAllLocales('/admin/shipping')
    await revalidateAllLocales('/checkout')
    return { success: true, message: await actionMessage('action_ShippingRateDeleted') }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function toggleShippingRate(id: string, isActive: boolean) {
  try {
    const session = await auth()
    requireAdmin(session)
    await connectToDatabase()
    await ShippingRate.findByIdAndUpdate(id, { isActive })
    await logAdminAudit({
      actor: session?.user,
      action: 'shipping_rate.toggle',
      entityType: 'ShippingRate',
      entityId: id,
      after: { isActive },
    })
    clearShippingRatesCache()
    await revalidateAllLocales('/admin/shipping')
    await revalidateAllLocales('/checkout')
    return { success: true, message: await actionMessage('action_ShippingRateUpdated') }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}
