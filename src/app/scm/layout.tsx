import type { Metadata, Viewport } from "next";
import "./scm-theme.css";

export const viewport: Viewport = {
  themeColor: "#1e293b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "식자재 구매관리(SCM) 데모 시스템 | 드래곤알피에이",
  description:
    "발주자·본사 구매담당·외부 협력업체 3자 연동 식자재 구매관리(발주·승인·알림톡·분할입고·거래명세서 OCR·단가소급·세금계산서 정산대사·외부몰 RPA) 데모 시스템",
};

export default function ScmDemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
