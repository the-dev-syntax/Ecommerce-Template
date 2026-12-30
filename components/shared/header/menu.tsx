import CartButton from './cart-button'
import UserButton from './user-button'
import { MenuIcon } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import ThemeSwitcher from './theme-switcher'
import LanguageSwitcher from './language-switcher'
import { useTranslations } from 'next-intl'
  

const Menu = ({ forAdmin = false }: { forAdmin?: boolean }) => {

   const t = useTranslations()

  return (
    <div className='flex justify-end'>
      <nav className='hidden md:flex gap-3 w-full'>
      <LanguageSwitcher />
      <ThemeSwitcher />
      <UserButton />
      {forAdmin ? null : <CartButton />}
      </nav>

      <nav className='md:hidden flex items-center gap-2'>
        {!forAdmin && <CartButton />}
        <Sheet>
          <SheetTrigger aria-label={t('Site Menu')} className='header-button size-11 grid place-items-center'>
            <MenuIcon className='h-6 w-6' />
          </SheetTrigger>
          <SheetContent className='bg-background text-foreground flex flex-col items-start  '>
            <SheetHeader className='w-full'>
              <div className='flex items-center justify-between '>
                   <SheetTitle className='  '>{t('Site Menu')}</SheetTitle>
                <SheetDescription></SheetDescription>
              </div>
            </SheetHeader>
            <LanguageSwitcher />
            <ThemeSwitcher />
            <UserButton />

          </SheetContent>
        </Sheet>
      </nav>
      
    </div>
  )
}

export default Menu
