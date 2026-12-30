'use client'

import * as React from 'react'
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes'
import useColorStore from '@/hooks/use-color-store'


export function ColorProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {

  return <NextThemesProvider {...props}><Palette />{children}</NextThemesProvider>
}

function Palette() {
  const { resolvedTheme } = useTheme()
  const { updateCssVariables } = useColorStore(resolvedTheme ?? 'light')
  React.useEffect(updateCssVariables, [updateCssVariables])
  return null
}
