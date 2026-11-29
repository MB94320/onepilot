import { useId } from "react";
import type { LanguageCode } from "@/config/translations";

function FlagFR() {
  return (
    <svg
      className="h-3 w-[18px] shrink-0 rounded-sm shadow-sm"
      viewBox="0 0 3 2"
      aria-hidden="true"
    >
      <path
        fill="#EC1B24"
        d="M0 0h3v2H0z"
      />

      <path
        fill="#fff"
        d="M0 0h2v2H0z"
      />

      <path
        fill="#00266F"
        d="M0 0h1v2H0z"
      />
    </svg>
  );
}

function FlagEN() {
  const clipId = useId();
  return (
    <svg
      className="h-3 w-[18px] shrink-0 rounded-sm shadow-sm"
      viewBox="0 0 50 30"
      aria-hidden="true"
    >
      <clipPath id={clipId}>
        <path d="M0 0v30h50V0z" />
      </clipPath>

      <g clipPath={`url(#${clipId})`}>
        <path
          d="M0 0v30h50V0z"
          fill="#012169"
        />

        <path
          d="M0 0l50 30M50 0L0 30"
          stroke="#fff"
          strokeWidth="6"
        />

        <path
          d="M0 0l50 30M50 0L0 30"
          stroke="#C8102E"
          strokeWidth="4"
        />

        <path
          d="M25 0v30M0 15h50"
          stroke="#fff"
          strokeWidth="10"
        />

        <path
          d="M25 0v30M0 15h50"
          stroke="#C8102E"
          strokeWidth="6"
        />
      </g>
    </svg>
  );
}

function FlagES() {
  return (
    <svg
      className="h-3 w-[18px] shrink-0 rounded-sm shadow-sm"
      viewBox="0 0 3 2"
      aria-hidden="true"
    >
      <path
        fill="#C8102E"
        d="M0 0h3v2H0z"
      />

      <path
        fill="#FFD100"
        d="M0 .5h3v1H0z"
      />
    </svg>
  );
}

export default function LanguageFlag({
  language,
}: {
  language: LanguageCode;
}) {
  if (language === "EN") {
    return <FlagEN />;
  }

  if (language === "ES") {
    return <FlagES />;
  }

  return <FlagFR />;
}
