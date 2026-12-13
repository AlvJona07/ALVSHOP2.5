import React from "react";
import { StoreShell } from "@/components/layout/StoreShell";

export default function StoreGroupLayout({ children }: { children: React.ReactNode }) {
  return <StoreShell>{children}</StoreShell>;
}
