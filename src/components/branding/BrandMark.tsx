import Image from "next/image";

export default function BrandMark({ variant = "symbol", className = "" }: Readonly<{ variant?: "symbol" | "wordmark"; className?: string }>) {
  const assets = variant === "wordmark"
    ? { light: "/brand/p6one-saas/logo-saas-light-transparent.png", dark: "/brand/p6one-saas/logo-saas-dark-transparent.png" }
    : { light: "/brand/p6one-saas/icon-light.png", dark: "/brand/p6one-saas/icon-dark.png" };
  return <span className={`inline-block shrink-0 ${className}`}>
    <Image src={assets.light} alt="P6ONE SaaS" width={1254} height={1254} priority className="h-full w-full object-contain dark:hidden" />
    <Image src={assets.dark} alt="P6ONE SaaS" width={1254} height={1254} priority className="hidden h-full w-full object-contain dark:block" />
  </span>;
}
