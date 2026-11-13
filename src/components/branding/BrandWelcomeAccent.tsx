import Image from "next/image";
import BrandMark from "./BrandMark";

/** Compact decorative reuse of the official assets; no new brand or action. */
export default function BrandWelcomeAccent() {
  return <span data-p6-brand-accent aria-hidden="true" className="relative inline-flex h-16 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl">
    <Image src="/brand/p6one-saas/wallpaper-light.png" alt="" fill sizes="144px" className="object-cover opacity-50 dark:hidden" />
    <Image src="/brand/p6one-saas/wallpaper-dark.png" alt="" fill sizes="144px" className="hidden object-cover opacity-50 dark:block" />
    <BrandMark variant="wordmark" className="relative h-8 w-28" />
  </span>;
}
