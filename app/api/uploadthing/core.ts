import { createUploadthing, type FileRouter } from 'uploadthing/next'
import { UploadThingError } from 'uploadthing/server'
import { auth } from '@/auth'

const f = createUploadthing()

// FileRouter for your app, can contain multiple FileRoutes
export const ourFileRouter = {
  // Define as many FileRoutes as you like, each with a unique routeSlug
   /* 
   mediaUploader: f({ 
    image: { maxFileSize: "4MB", maxFileCount: 5 }, 
     video: { maxFileSize: "16MB", maxFileCount: 1 }  
   })
  */
  imageUploader: f({ image: { maxFileSize: '4MB', maxFileCount: 10 } })   
   
    .middleware(async () => {
      // This code runs on your server before upload
      const session = await auth()

      // Only admins with two-factor authentication may upload content images
      if (
        !session ||
        session.user.role !== 'admin' ||
        !session.user.twoFactorEnabled
      )
        throw new UploadThingError('Unauthorized')

      // Whatever is returned here is accessible in onUploadComplete as `metadata`
      return { userId: session?.user?.id }
    })
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .onUploadComplete(async ({ metadata, file }) => {
      // This code RUNS ON YOUR SERVER after upload  

      // !!! Whatever is returned here is sent to the clientside `onClientUploadComplete` callback
      return { uploadedBy: metadata.userId }
    }),
} satisfies FileRouter

export type OurFileRouter = typeof ourFileRouter