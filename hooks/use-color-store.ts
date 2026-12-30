import { create } from 'zustand'
import { persist } from 'zustand/middleware'

function palette(name: string, light: string, dark: string) {
  return {
    name,
    root: { '--primary': light, '--primary-foreground': '204 60% 99%', '--ring': light },
    dark: { '--primary': dark, '--primary-foreground': '216 40% 12%', '--ring': dark },
  }
}

const availableColors = [
  palette('Cloud Blue', '203 61% 32%', '198 62% 78%'),
  palette('Rose Quartz', '340 35% 39%', '345 59% 83%'),
  palette('Twilight', '236 30% 39%', '232 53% 82%'),
]

// Keep user preferences, but never persist stale CSS palettes.
export const colorStore = create<{ userColor?: string }>()(
  persist(() => ({}), {
    name: 'colorStore',
    merge: (saved) => ({ userColor: (saved as { userColor?: string })?.userColor }),
  })
)

export default function useColorStore(theme = 'light') {
  const selected = colorStore((state) => state.userColor)
  const color = availableColors.find(c => c.name === selected) ?? availableColors[0]
  const cssColors: Record<string, string> = theme === 'dark' ? color.dark : color.root
  return {
    availableColors, color, cssColors,
    setColor: (name: string) => colorStore.setState({ userColor: name }),
    updateCssVariables: () => {
      for (const [key, value] of Object.entries(cssColors)) {
        document.documentElement.style.setProperty(key, value)
      }
    },
  }
}
