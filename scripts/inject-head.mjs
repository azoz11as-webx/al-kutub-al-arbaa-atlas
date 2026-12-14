// Expo's "single" web output ignores src/app/+html.tsx, so the PWA and sharing tags are written into dist/index.html here.
import fs from "node:fs";

const installSrc = fs.readFileSync(new URL("../src/lib/install.ts", import.meta.url), "utf8");
const captureMatch = /export const INSTALL_CAPTURE = `([\s\S]*?)`;/.exec(installSrc);
if (!captureMatch) {
  console.error("INSTALL_CAPTURE is missing from src/lib/install.ts");
  process.exit(1);
}
const capture = captureMatch[1];

const file = new URL("../dist/index.html", import.meta.url);
let html = fs.readFileSync(file, "utf8");
if (!html.includes('rel="manifest"')) {
  const desc = "أطلس رواة الكتب الأربعة: خريطة تاريخية تفاعلية ومحاكاة حية لرواة الحديث الإمامي.";
  const tags = `
    <meta name="description" content="${desc}" />
    <meta name="theme-color" content="#000000" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="الأربعة" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="الكتب الأربعة" />
    <meta property="og:title" content="أطلس الكتب الأربعة" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:url" content="https://al-kutub-al-arbaa.pages.dev/atlas" />
    <meta property="og:image" content="https://al-kutub-al-arbaa.pages.dev/icons/icon-512.png" />
    <meta property="og:locale" content="ar_AR" />
    <meta name="twitter:card" content="summary" />
    <script>${capture}</script>
  `;
  html = html.replace("</head>", tags + "</head>").replace('<html lang="ar">', '<html lang="ar" dir="rtl">');
  fs.writeFileSync(file, html);
}
if (html.includes('name="theme-color"')) {
  html = html.replace(/<meta name="theme-color" content="[^"]*" \/>/, '<meta name="theme-color" content="#000000" />');
} else {
  html = html.replace("</head>", '    <meta name="theme-color" content="#000000" />\n  </head>');
}
if (!html.includes("kutub-shell-bg")) {
  html = html.replace(
    "</head>",
    `<style id="kutub-shell-bg">html,body,#root{height:100%;background:#000;color:#E7E9EA}body{margin:0}::selection{background:#143D2E;color:#E6FFF4}:focus-visible{outline:2px solid #6ED9A8;outline-offset:2px}</style>\n  </head>`,
  );
}
fs.writeFileSync(file, html);
console.log("head tags", html.includes('rel="manifest"'));

