import { TextClassContext } from "@/shared/ui/text";
import { cn } from "@/shared/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Platform, Pressable } from "react-native";
import { controlHeight, MIN_TOUCH_TARGET } from "@jc/design";

const buttonVariants = cva(
  cn(
    "group shrink-0 flex-row items-center justify-center gap-2 rounded-md shadow-none",
    Platform.select({
      web: "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-[3px] disabled:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    }),
  ),
  {
    variants: {
      variant: {
        default: cn(
          "bg-primary active:bg-primary/90",
          Platform.select({ web: "hover:bg-primary/90" }),
        ),
        destructive: cn(
          "bg-destructive active:bg-destructive/90 dark:bg-destructive/60",
          Platform.select({
            web: "hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
          }),
        ),
        outline: cn(
          "border-border bg-background active:bg-accent dark:bg-input/30 dark:border-input dark:active:bg-input/50 border",
          Platform.select({
            web: "hover:bg-accent dark:hover:bg-input/50",
          }),
        ),
        secondary: cn(
          "bg-secondary active:bg-secondary/80",
          Platform.select({ web: "hover:bg-secondary/80" }),
        ),
        ghost: cn(
          "active:bg-accent dark:active:bg-accent/50",
          Platform.select({ web: "hover:bg-accent dark:hover:bg-accent/50" }),
        ),
        link: "",
      },
      size: {
        default: cn("h-10 px-4 py-2", Platform.select({ web: "has-[>svg]:px-3" })),
        sm: cn("h-8 gap-1.5 rounded-md px-3", Platform.select({ web: "has-[>svg]:px-2.5" })),
        lg: cn("h-11 rounded-md px-6", Platform.select({ web: "has-[>svg]:px-4" })),
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const buttonTextVariants = cva(
  cn(
    "text-foreground text-sm font-medium",
    Platform.select({ web: "pointer-events-none transition-colors" }),
  ),
  {
    variants: {
      variant: {
        default: "text-primary-foreground",
        destructive: "text-white",
        outline: cn(
          "group-active:text-accent-foreground",
          Platform.select({ web: "group-hover:text-accent-foreground" }),
        ),
        secondary: "text-secondary-foreground",
        ghost: "group-active:text-accent-foreground",
        link: cn(
          "text-primary group-active:underline",
          Platform.select({ web: "underline-offset-4 hover:underline group-hover:underline" }),
        ),
      },
      size: {
        default: "",
        sm: "",
        lg: "",
        icon: "",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentProps<typeof Pressable> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof buttonVariants>;

/**
 * Un bouton désactivé passe en gris creusé et texte atténué, sans transparence :
 * l'azur à 50 % sous un texte blanc tombait à 1,9:1 et se lisait comme un
 * bouton cassé plutôt qu'en attente (audit du 2 décembre).
 */
const DISABLED_FILL = "bg-muted border-border active:bg-muted";
const DISABLED_TEXT = "text-muted-foreground text-sm font-medium";

/**
 * Les boutons compacts (32 pt) restent atteignables au doigt : la zone active
 * déborde jusqu'aux 44 pt de `MIN_TOUCH_TARGET`.
 */
const COMPACT_HIT_SLOP = (MIN_TOUCH_TARGET - controlHeight.compact) / 2;

function Button({ className, variant, size, hitSlop, ...props }: ButtonProps) {
  const filled = variant !== "ghost" && variant !== "link";
  return (
    <TextClassContext.Provider
      value={props.disabled ? DISABLED_TEXT : buttonTextVariants({ variant, size })}
    >
      <Pressable
        className={cn(
          buttonVariants({ variant, size }),
          props.disabled && filled && DISABLED_FILL,
          className,
        )}
        role="button"
        hitSlop={hitSlop ?? (size === "sm" ? COMPACT_HIT_SLOP : undefined)}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
