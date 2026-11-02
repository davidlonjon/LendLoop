import Link from "next/link";
import { cn } from "@/lib/utils";

/** The LendLoop mark, the same drawing as app/icon.svg. */
function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M10 6.5h4.5v14H23V25H10z" className="fill-primary-foreground" />
    </svg>
  );
}

/** The mark and the name, linking home. */
export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2.5 rounded-lg text-foreground outline-none", className)}
    >
      <LogoMark />
      <span className="text-[19px] font-extrabold tracking-tight">LendLoop</span>
    </Link>
  );
}
