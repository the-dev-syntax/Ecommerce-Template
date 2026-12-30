import { useCallback, useMemo } from 'react'

import { getBrandPalette } from '@/lib/colors'
import useSettingStore from '@/hooks/use-setting-store'

/**
 * The storefront palette is derived from the admin brand settings, so changes
 * to primaryColor/accentColor/fontFamily in settings affect the live store.
 */
export default function useColorStore(theme = 'light') {
  const primaryColor = useSettingStore(
    (state) => state.setting.brand.primaryColor
  )
  const accentColor = useSettingStore((state) => state.setting.brand.accentColor)
  const palette = useMemo(
    () => getBrandPalette(primaryColor, accentColor),
    [primaryColor, accentColor]
  )
  const cssColors = theme === 'dark' ? palette.dark : palette.light

  const updateCssVariables = useCallback(() => {
    for (const [key, value] of Object.entries(cssColors)) {
      document.documentElement.style.setProperty(key, value)
    }
  }, [cssColors])

  return { cssColors, updateCssVariables }
}
