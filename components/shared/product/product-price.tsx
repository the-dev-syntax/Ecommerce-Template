'use client'
import useSettingStore from '@/hooks/use-setting-store'
import { cn, formatCurrency, round2 } from '@/lib/utils'
import { getDirection } from '@/i18n-config'
import { useLocale, useTranslations } from 'next-intl'

const ProductPrice = ({
  price,
  className,
  listPrice = 0, // listPrice: The original price; used to show savings.
  isDeal = false,
  forListing = true, // forListing:(stylling) Tells the component where it's being used (listing or details page) to adjust its appearance accordingly.
  plain = false,
  convert = true,
  currencyCode,
}: {
  price: number
  className?: string
  listPrice?: number
  isDeal?: boolean
  forListing?: boolean
  plain?: boolean
  convert?: boolean
  currencyCode?: string
}) => {
  const { setting, getCurrency } = useSettingStore()
  const currency =
    (currencyCode &&
      setting.availableCurrencies.find((c) => c.code === currencyCode)) ||
    getCurrency()
  const t = useTranslations()
  const locale = useLocale()
  // In RTL layouts the currency symbol is rendered after the amount so it
  // appears on the left of the number.
  const isRtl = getDirection(locale) === 'rtl'
  const rate = convert === false ? 1 : currency.convertRate
  const convertedPrice = round2(rate * price)
  const convertedListPrice = round2(rate * listPrice)
  const decimals = currency.decimals ?? 2

  const discountPercent =
    convertedListPrice > convertedPrice && convertedPrice > 0
      ? Math.min(
          99,
          Math.round(
            (100 * (convertedListPrice - convertedPrice)) / convertedListPrice
          )
        )
      : 0
  const amount = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(convertedPrice)
  const symbol = <bdi className="text-sm">{currency.symbol}</bdi>
  const priceNode = (
    <span
      className="inline-flex items-baseline gap-1 whitespace-nowrap"
      dir="ltr"
    >
      {!isRtl && symbol}
      <bdi>{amount}</bdi>
      {isRtl && symbol}
    </span>
  )

  return plain ? (
    formatCurrency(
      convertedPrice,
      currency.code,
      currency.locale,
      currency.decimals
    )
  ) : !discountPercent ? (
    <div className={cn('text-xl lg:text-2xl', className)}>{priceNode}</div>
  ) : isDeal ? (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-center items-center gap-2">
        <span className="bg-red-700 rounded-sm p-1 text-white text-sm font-semibold">
          {discountPercent}% {t('Off')}
        </span>
        <span className="text-red-700 text-xs font-bold">
          {t('Limited time deal')}
        </span>
      </div>
      <div
        className={`flex flex-wrap ${forListing ? 'justify-center' : ''} items-center gap-2`}
      >
        <div className={cn('text-xl lg:text-2xl', className)}>{priceNode}</div>
        <div className="text-muted-foreground text-xs py-2">
          {t('Was')}:{' '}
          <span className="line-through">
            {formatCurrency(
              convertedListPrice,
              currency.code,
              currency.locale,
              currency.decimals
            )}
          </span>
        </div>
      </div>
    </div>
  ) : (
    <div className="">
      <div className="flex flex-wrap justify-center gap-3">
        <div className="text-xl lg:text-2xl text-orange-700">
          -{discountPercent}%
        </div>
        <div className={cn('text-xl lg:text-2xl', className)}>{priceNode}</div>
      </div>
      <div className="text-muted-foreground text-xs py-2">
        {t('List price')}:{' '}
        <span className="line-through">
          {formatCurrency(
            convertedListPrice,
            currency.code,
            currency.locale,
            currency.decimals
          )}
        </span>
      </div>
    </div>
  )
}

export default ProductPrice
