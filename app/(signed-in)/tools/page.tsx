import type { Metadata } from "next";
import { AllTools } from "@/components/AllTools";

export const metadata: Metadata = { title: "All tools" };

export default function Page() {
  return <AllTools />;
}
