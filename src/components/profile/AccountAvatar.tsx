"use client";

import Image from "next/image";
import { useState } from "react";

export function getAccountInitials(fullName: string) {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "OP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export default function AccountAvatar({ avatarUrl, fullName, size, className }: Readonly<{
  avatarUrl: string | null;
  fullName: string;
  size: number;
  className: string;
}>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <div className={`overflow-hidden ${className}`}>
      {avatarUrl && failedUrl !== avatarUrl
        ? <Image src={avatarUrl} alt={`Avatar de ${fullName}`} width={size} height={size} unoptimized className="h-full w-full object-cover" onError={() => setFailedUrl(avatarUrl)} />
        : getAccountInitials(fullName)}
    </div>
  );
}
