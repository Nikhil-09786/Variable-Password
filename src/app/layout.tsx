import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UVAS — Universal Variable Authentication System",
  description:
    "Programmable variable-driven authentication pattern studio, restricted AST simulator, and cryptographic identity architecture.",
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
