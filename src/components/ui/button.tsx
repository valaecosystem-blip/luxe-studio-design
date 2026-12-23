import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold cursor-pointer disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "key [--face:var(--mint)] text-ink",
        lime: "key [--face:var(--lime)] text-ink",
        destructive: "key [--face:var(--destructive)] text-ink",
        outline: "key [--face:var(--navy-lift)] text-foreground",
        secondary: "key [--face:var(--navy-lift)] text-foreground",
        ghost: "transition-colors hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 pointer-coarse:h-11",
        xs: "h-6 gap-1 rounded-md px-2 text-xs [&_svg]:size-3",
        sm: "h-8 rounded-md px-3 text-[0.8125rem] pointer-coarse:h-10",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9 pointer-coarse:size-11",
        "icon-xs": "h-6 w-6 [&_svg]:size-3",
        "icon-sm": "h-8 w-8 pointer-coarse:size-10",
        "icon-lg": "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
