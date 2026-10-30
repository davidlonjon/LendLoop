import type { Metadata } from "next";
import { MyListings } from "@/components/MyListings";

export const metadata: Metadata = { title: "My listings" };

export default function Page() {
  return <MyListings />;
}
