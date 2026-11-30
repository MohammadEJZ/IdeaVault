import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-[0.985] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/92 hover:shadow-sm",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/75 border border-border/60",
        outline:
          "border border-border bg-surface text-foreground hover:bg-surface-muted hover:border-border",
        ghost: "text-foreground/80 hover:bg-accent hover:text-foreground",
        subtle: "bg-surface-muted text-foreground/85 hover:bg-accent",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/92",
        "destructive-ghost":
          "text-destructive hover:bg-destructive-soft hover:text-destructive",
        link: "text-primary underline-offset-4 hover:underline",
        sidebar:
          "text-sidebar-foreground/80 hover:bg-sidebar-hover hover:text-sidebar-foreground",
      },
      size: {
        default: "h-8.5 px-3.5 py-2",
        sm: "h-7.5 px-2.5 text-xs rounded-md",
        xs: "h-6.5 px-2 text-[11px] rounded-md gap-1.5",
        lg: "h-10 px-5 text-sm",
        icon: "h-8.5 w-8.5 p-0",
        "icon-sm": "h-7.5 w-7.5 p-0 rounded-md",
        "icon-xs": "h-6.5 w-6.5 p-0 rounded-md",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  )
);
Button.displayName = "Button";

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn("h-4 w-4 animate-spin", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.22" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export { buttonVariants };
