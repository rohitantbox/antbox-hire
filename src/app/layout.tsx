import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Questrial } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import "./globals.css";

// Century Gothic where it's installed; Questrial (the closest free match) everywhere else.
const questrial = Questrial({ variable: "--font-questrial", subsets: ["latin"], weight: "400", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AntBox Hire", template: "%s · AntBox Hire" },
  description: "Screening and hiring AntBox's interns and team.",
  applicationName: "AntBox Hire",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "AntBox Hire", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
};

// Applies the saved theme before first paint, as in Pit, People and Trail. A saved choice wins;
// otherwise follow the device's light/dark setting.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" data-theme="light" className={`${questrial.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body className="min-h-full">
        {/* Gives icons a slight hand-drawn wobble (svg.lucide in globals.css). */}
        <svg width="0" height="0" aria-hidden className="absolute">
          <filter id="rough" x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
        {children}
      </body>
    </html>
  );
}
