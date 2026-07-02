import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SF6 Combo Damage Calculator",
  description: "Street Fighter 6 combo damage calculator for M. Bison.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
