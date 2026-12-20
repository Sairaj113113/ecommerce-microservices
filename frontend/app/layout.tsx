import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "NOVA — Electronics Store",
  description: "A demo storefront powered by the Self-Healing Cloud microservices."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}