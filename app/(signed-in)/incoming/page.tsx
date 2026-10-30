import type { Metadata } from "next";
import { IncomingRequests } from "@/components/IncomingRequests";

export const metadata: Metadata = { title: "Incoming requests" };

export default function Page() {
  return <IncomingRequests />;
}
