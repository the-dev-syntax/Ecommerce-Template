import { SearchIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../ui/select'
import { getAllCategories } from '@/lib/actions/product.actions'
import { getSetting } from '@/lib/actions/setting.actions'
import { getTranslations, getLocale } from 'next-intl/server'
import { i18n } from '@/i18n-config'

export default async function Search() {

 const { site: { name } } = await getSetting()
 const t = await getTranslations()
 const locale = await getLocale()
 // A plain <form action> cannot infer the active locale; keep non-default
 // locales on their localized search route.
 const searchAction =
   locale === i18n.defaultLocale ? '/search' : `/${locale}/search`

 const categories = await getAllCategories()

  return (
    <form action={searchAction} method='GET' className='store-search'>
      <Select name='category'>
         <SelectTrigger className='w-auto max-w-[36%] border-none bg-transparent text-sm gap-1'>
          <SelectValue placeholder={t('All')} />
        </SelectTrigger>
        <SelectContent position='popper'>
          <SelectItem value='all'>{t('All')}</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category} value={category}>
              {t.has(category) ? t(category) : category}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        className='flex-1 min-w-0 border-0 bg-transparent h-full text-base md:text-sm'
         placeholder={t('Search Site', { name })}
        name='q'
        type='search'
      />
      <button
        aria-label={t('Search Site', { name })} type='submit'
        className='px-3 text-foreground'
      >
        <SearchIcon className='size-5 stroke-[1.5]' />
      </button>
    </form>
  )
}
