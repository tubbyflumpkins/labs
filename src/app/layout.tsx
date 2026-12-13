import type { Metadata } from "next";
import Navigation from "@/components/Navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "Labs",
  description: "Parametric design tools: shelves and plywood aircraft",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Navigation />
        <main style={{
          maxWidth: '1100px',
          margin: '0 auto',
          padding: '48px 64px'
        }}>
          {children}
        </main>
      </body>
    </html>
  );
}
