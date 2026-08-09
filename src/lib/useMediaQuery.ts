import { useEffect, useState } from 'react'

/**
 * Subscribes to a media query.
 *
 * For layout that CSS can handle, use CSS. This is for the cases where a
 * JavaScript value genuinely differs — how many weeks of habit history
 * to build, not how to style them.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  )

  useEffect(() => {
    const list = window.matchMedia(query)
    const onChange = () => setMatches(list.matches)

    onChange()
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [query])

  return matches
}

/** Below Tailwind's `md`, i.e. phone territory. */
export const NARROW = '(max-width: 767px)'
