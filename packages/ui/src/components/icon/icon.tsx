import type { IconProps as PhosphorIconProps } from '@phosphor-icons/react'
import type { RecipeVariants } from '@react-foundry/style'
import { useState } from 'react'
import { IconMap } from './icon-map'
import { iconClass } from './icon.css'

type IconVariants = NonNullable<RecipeVariants<typeof iconClass>>

export type IconName = keyof typeof IconMap

/** Every icon foundry ships, in map order. Lets a listing follow the map without copying it. */
export const iconNames = Object.keys(IconMap) as IconName[]

export type IconProps = Omit<PhosphorIconProps, 'ref' | 'size' | 'color'> & {
  name: IconName
  rotate?: IconVariants['rotate']
  size?: IconVariants['size']
  /**
   * Turns the icon continuously, to show work in progress. Turning it off lets the
   * current turn finish first, so even the shortest spin is one full revolution.
   */
  spin?: boolean
}

export const Icon = ({ name, rotate, size = 'md', spin = false }: IconProps) => {
  const IconComponent = IconMap[name]

  // Trails `spin` on the way out: it starts with the prop but only stops at the end of
  // a turn, where the icon is back at its resting angle and removing the animation
  // does not jump.
  const [isSpinning, setIsSpinning] = useState(spin)
  if (spin && !isSpinning) setIsSpinning(true)

  return (
    <div
      className={iconClass({ rotate, size, spin: isSpinning })}
      onAnimationIteration={() => {
        if (!spin) setIsSpinning(false)
      }}
    >
      <IconComponent size={16} />
    </div>
  )
}
