import type { Metadata } from "next";
import { ToolDetails } from "@/components/ToolDetails";

export const metadata: Metadata = { title: "Tool" };

// A tool's own page. The ID comes from the address and Convex checks it.
export default async function ToolPage({ params }: { params: Promise<{ toolId: string }> }) {
  const { toolId } = await params;
  return <ToolDetails toolId={toolId} />;
}
