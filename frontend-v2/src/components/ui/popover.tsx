import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { cn } from "@/lib/utils"

/**
 * Plovoucí panel u pole (DESIGN.md §6, #762), zatím jen pro výběr data (`shared/DateField`). Radix obstará
 * polohu pod polem, Esc, klik mimo, past fokusu (`modal`) i návrat fokusu. Papírová karta nad modálem.
 */
const Popover = PopoverPrimitive.Root
const PopoverAnchor = PopoverPrimitive.Anchor

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "start", sideOffset = 4, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref} align={align} sideOffset={sideOffset} collisionPadding={8}
      className={cn(
        // Nad modálem (--z-modal), aby panel fungoval i ve formuláři v dialogu.
        "z-(--z-dialog) rounded-xl border border-rule-soft bg-sheet p-3 text-(--text-main) shadow-lift outline-none",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
))
PopoverContent.displayName = PopoverPrimitive.Content.displayName

export { Popover, PopoverAnchor, PopoverContent }
