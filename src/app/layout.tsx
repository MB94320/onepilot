import type { Metadata } from "next";
import { AuthProvider } from "@/lib/AuthContext";
import Providers from "./providers"; // Nouveau fichier à créer
import "./globals.css";
import "@/components/p6/p6.css";

export const metadata: Metadata = {
  title: { default: "P6ONE SaaS", template: "%s · P6ONE SaaS" },
  description: "De l’opportunité à la performance.",
  icons: { icon: "/brand/p6one-saas/icon-light.png", apple: "/brand/p6one-saas/icon-light.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <body>
        <Providers>
          <AuthProvider>
            {children}
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
