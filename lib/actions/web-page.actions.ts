'use server'

import { connectToDatabase } from '@/lib/db'
import { auth } from "@/auth"
import WebPage, { IWebPage } from '../db/models/web-page.model'
import { formatError } from '../utils'
import { IWebPageInput, IWebPageUpdate } from '@/types'
import { WebPageInputSchema, WebPageUpdateSchema } from '../validator'
import { revalidateAllLocales } from '../utils-serverOnly'
import { logAdminAudit } from '../audit'
import { actionMessage } from '../action-message'


// DELETE WEB PAGE - ADMIN
export const deleteWebPage = async (id:string) => {
    try{
        await (connectToDatabase())
        const session = await auth()
        if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
            throw new Error('Admin permission required')

        const res = await WebPage.findByIdAndDelete(id)
        if (!res) throw new Error('Web page not found')

        await logAdminAudit({
          actor: session.user,
          action: 'webpage.delete',
          entityType: 'WebPage',
          entityId: id,
          before: { title: res.title, slug: res.slug, isPublished: res.isPublished },
        })
        
         await revalidateAllLocales('/admin/web-pages')
        return {
         success: true,
         message: await actionMessage('action_WebPageDeleted'),   
        }

    } catch (error) {
        return { success: false, message: formatError(error) }
      }
}

// GET ALL WEB PAGES - ADMIN
export const getAllWebPages = async () => {

  await connectToDatabase()

  const session = await auth()
  if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
  throw new Error('Admin permission required')

  const WebPages = await WebPage.find()
  if (!WebPages) throw new Error('WebPages not found')

  return JSON.parse(JSON.stringify(WebPages)) as IWebPage[]
}

// GET ONE WEB PAGE BY ID - ADMIN
export async function getWebPageById(webPageId: string) {
  const session = await auth()
  if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')

  await connectToDatabase()

  const webPage = await WebPage.findById(webPageId)
   if (!webPage) throw new Error('WebPage not found')

  return JSON.parse(JSON.stringify(webPage)) as IWebPage
}

// GET ONE PAGE BY SLUG - PUBLIC
export async function getWebPageBySlug(slug: string): Promise<IWebPage | null> {
  await connectToDatabase()

  const webPage = await WebPage.findOne({ slug, isPublished: true })
  // Missing/unpublished pages are a 404, not a server error.
  if (!webPage) return null

  return JSON.parse(JSON.stringify(webPage)) as IWebPage
}
// GET ALL PAGES SLUGS - PUBLIC
export async function getAllWebPageSlugs() {
  await connectToDatabase()

  const slugs = await WebPage.find({ isPublished: true }).select({
    slug: 1,
    _id: 0,
  });

  if (!slugs) throw new Error('WebPage not found')

  return JSON.parse(JSON.stringify(slugs)) 
}

// CREATE WEB PAGE - ADMIN
export async function createWebPage(data: IWebPageInput) {

    const session = await auth()
    if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')

 try {
    const webPage = WebPageInputSchema.parse(data)
    await connectToDatabase()
    // avoid doublicating slugs which will prevent fetching the page and cause errors

    const created = await WebPage.create(webPage)
    await logAdminAudit({
      actor: session.user,
      action: 'webpage.create',
      entityType: 'WebPage',
      entityId: String(created._id),
      after: { title: created.title, slug: created.slug, isPublished: created.isPublished },
    })
    await revalidateAllLocales('/admin/web-pages')

    return {
      success: true,
      message: await actionMessage('action_WebPageCreated'),
    }

  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// UPDATE WEB PAGE - ADMIN
export async function updateWebPage(data: IWebPageUpdate) {
    try{
    const webPage = WebPageUpdateSchema.parse(data)

    await connectToDatabase()

    const session = await auth()
    if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')

    const previous = await WebPage.findById(webPage._id).lean()
    const updatedPage  = await WebPage.findByIdAndUpdate(webPage._id, webPage)
    if (!updatedPage ) throw new Error('WebPage not found. Could not perform update.')

    await logAdminAudit({
      actor: session.user,
      action: 'webpage.update',
      entityType: 'WebPage',
      entityId: webPage._id,
      before: previous
        ? { title: previous.title, slug: previous.slug, isPublished: previous.isPublished }
        : undefined,
      after: { title: webPage.title, slug: webPage.slug, isPublished: webPage.isPublished },
    })

    await revalidateAllLocales('/admin/web-pages')
    
    return {
      success: true,
      message: await actionMessage('action_WebPageUpdated'),
    }
  } catch (error){
     return { success: false, message: formatError(error) }
  }
}

// GET ALL WEB PAGES FOR SITEMAP - PUBLIC
export async function getAllWebPagesForSitemap() {
  await connectToDatabase()
  const webPages = await WebPage.find({ isPublished: true }, 'slug updatedAt')
    .sort({ updatedAt: -1 })
    .lean()

  if (!webPages) throw new Error('WebPages not found')

  return JSON.parse(JSON.stringify(webPages)) as { slug: string; updatedAt: Date }[]
}
