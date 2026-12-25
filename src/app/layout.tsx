import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UVAS — Universal Variable Authentication System",
  description:
    "A login system where the password changes every minute: a secret part, a part you work out from the clock, and a passkey.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased selection:bg-sky-500/30 selection:text-sky-100">
        {children}
      </body>
    </html>
  );
}
