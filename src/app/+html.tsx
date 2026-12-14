import { ScrollViewStyleReset } from "expo-router/html";
import type { ReactNode } from "react";
import { INSTALL_CAPTURE } from "../lib/install";

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>أطلس الكتب الأربعة</title>
        <meta name="description" content="أطلس رواة الكتب الأربعة: خريطة تاريخية تفاعلية." />
        <meta name="theme-color" content="#000000" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="الأربعة" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="الكتب الأربعة" />
        <meta property="og:title" content="أطلس الكتب الأربعة" />
        <meta property="og:description" content="أطلس رواة الكتب الأربعة: خريطة تاريخية تفاعلية ومحاكاة حية لرواة الحديث الإمامي." />
        <meta property="og:url" content="https://al-kutub-al-arbaa.pages.dev/atlas" />
        <meta property="og:image" content="https://al-kutub-al-arbaa.pages.dev/icons/icon-512.png" />
        <meta property="og:locale" content="ar_AR" />
        <meta name="twitter:card" content="summary" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE }} />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body, #root { height: 100%; background: #000000; color: #E7E9EA; }
              body { margin: 0; }
              ::selection { background: #143D2E; color: #E6FFF4; }
              :focus-visible { outline: 2px solid #6ED9A8; outline-offset: 2px; }
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
