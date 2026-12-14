import type { Metadata, Viewport } from "next";
import "./hr-theme.css";

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "인사·근태",
  description: "출퇴근·조퇴·연차신청·근태기록·조직도·사내공지·전자계약·급여명세서 독립 HR 웹앱",
  manifest: "/hr-manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "드래곤HR",
  },
};

export default function HrStandaloneLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
