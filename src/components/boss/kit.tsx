import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function Glass({
  title,
  action,
  note,
  className,
  children,
}: {
  title?: string;
  action?: ReactNode;
  note?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("glass min-w-0 rounded-2xl p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h3 className="text-lg font-semibold">{title}</h3>}
            {note && <p className="mt-0.5 max-w-[60ch] text-sm text-muted-foreground">{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="well flex flex-wrap items-center justify-between gap-4 rounded-xl px-5 py-6">
      <p className="max-w-[52ch] text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

const TONES = {
  plain: "bg-muted text-foreground",
  mint: "bg-mint/18 text-mint",
  lime: "bg-lime/18 text-lime",
  red: "bg-destructive/18 text-destructive",
  iris: "bg-iris/25 text-foreground",
};
export type Tone = keyof typeof TONES;

export function Pill({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function ExampleTag({ show }: { show: boolean | undefined }) {
  return show ? <Pill tone="iris">Example</Pill> : null;
}

/** A row in a list: title and detail on the left, controls on the right. */
export function Row({
  title,
  detail,
  tag,
  lead,
  children,
}: {
  title: ReactNode;
  detail?: ReactNode;
  tag?: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b py-3.5 first:pt-0 last:border-0 last:pb-0">
      {lead}
      <div className="min-w-[10rem] flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-medium">
          <span className="min-w-0 break-words">{title}</span>
          {tag}
        </div>
        {detail && <div className="mt-0.5 text-sm break-words text-muted-foreground">{detail}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}

export function SwitchRow({
  title,
  detail,
  on,
  onChange,
  disabled,
  lead,
}: {
  title: string;
  detail?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  lead?: ReactNode;
}) {
  const id = useId();
  return (
    <li className="flex items-center gap-3.5 border-b py-3 first:pt-0 last:border-0 last:pb-0">
      {lead}
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-medium">{title}</span>
        {detail && <span className="block text-sm text-muted-foreground">{detail}</span>}
      </label>
      <Switch id={id} checked={on} onCheckedChange={onChange} disabled={disabled ?? false} />
    </li>
  );
}

/** A row of joined keys for choosing one of a few things. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
  small,
}: {
  options: { id: T; name: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="well flex max-w-full gap-1 overflow-x-auto rounded-xl p-1"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={cn(
            "cursor-pointer rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed",
            small ? "h-7 px-2.5 pointer-coarse:h-9" : "h-8 pointer-coarse:h-10",
            o.id === value
              ? "bg-linear-to-b from-foreground/25 to-foreground/12 text-foreground shadow-[inset_0_1px_0_oklch(1_0_0/30%),0_2px_4px_oklch(0_0_0/40%)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

export type Field = {
  name: string;
  label: string;
  type?:
    "text" | "number" | "date" | "datetime-local" | "email" | "password" | "textarea" | "select";
  options?: { value: string; label: string }[];
  required?: boolean;
  value?: string;
  placeholder?: string;
};

export function FormDialog({
  trigger,
  title,
  description,
  fields,
  submit,
  onSubmit,
  open: openProp,
  onOpenChange,
}: {
  trigger?: ReactNode;
  title: string;
  description?: string;
  fields: Field[];
  submit: string;
  onSubmit: (values: Record<string, string>) => void | Promise<void>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [inner, setInner] = useState(false);
  const open = openProp ?? inner;
  const setOpen = onOpenChange ?? setInner;
  const id = useId();
  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void onSubmit(
      Object.fromEntries(fields.map((f) => [f.name, String(data.get(f.name) ?? "").trim()])),
    );
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription className={description ? "" : "sr-only"}>
            {description ?? title}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handle} className="grid gap-4">
          {fields.map((f) => {
            const common = {
              id: `${id}-${f.name}`,
              name: f.name,
              required: f.required ?? false,
              defaultValue: f.value ?? "",
              placeholder: f.placeholder ?? "",
            };
            return (
              <div key={f.name} className="grid gap-1.5">
                <Label htmlFor={common.id}>{f.label}</Label>
                {f.type === "textarea" ? (
                  <Textarea {...common} rows={3} />
                ) : f.type === "select" ? (
                  <Select name={f.name} defaultValue={f.value ?? f.options?.[0]?.value ?? ""}>
                    <SelectTrigger id={common.id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {f.options?.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    {...common}
                    type={f.type ?? "text"}
                    {...(f.type === "password" ? { autoComplete: "new-password" } : {})}
                    {...(f.type === "number"
                      ? { min: "0.01", step: "0.01", inputMode: "decimal" as const }
                      : {})}
                  />
                )}
              </div>
            );
          })}
          <Button type="submit" className="mt-1 mb-1 justify-self-start">
            {submit}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** First press asks, second press does it. */
export function SureButton({ onSure, children, ...props }: ButtonProps & { onSure: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = window.setTimeout(() => setAsking(false), 4000);
    return () => window.clearTimeout(t);
  }, [asking]);
  return (
    <Button
      size="sm"
      {...props}
      variant={asking ? "destructive" : (props.variant ?? "ghost")}
      onClick={() => {
        if (asking) onSure();
        setAsking(!asking);
      }}
    >
      {asking ? "Yes, do it" : children}
    </Button>
  );
}

/** Must be held down for a moment, so it cannot be pressed by accident. */
export function HoldButton({
  onHeld,
  disabled,
  children,
}: {
  onHeld: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [down, setDown] = useState(false);
  const timer = useRef(0);
  const start = () => {
    if (disabled || down) return;
    setDown(true);
    timer.current = window.setTimeout(() => {
      setDown(false);
      onHeld();
    }, 1500);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setDown(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      disabled={disabled}
      data-down={down}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={stop}
      className="key relative grid size-44 shrink-0 cursor-pointer touch-none place-items-center overflow-hidden rounded-full text-ink select-none [--face:var(--destructive)] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 bottom-0 bg-ink/30",
          down ? "h-full transition-[height] duration-[1500ms] ease-linear" : "h-0",
        )}
      />
      <span className="relative px-6 text-center text-lg leading-tight font-semibold">
        {children}
      </span>
    </button>
  );
}

export function Monogram({ name, on = true }: { name: string; on?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl text-base font-semibold shadow-[inset_0_1px_0_oklch(1_0_0/35%),inset_0_-2px_0_oklch(0_0_0/25%),0_4px_8px_-4px_oklch(0_0_0/70%)]",
        on ? "bg-royal text-foreground" : "bg-charcoal text-muted-foreground",
      )}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
