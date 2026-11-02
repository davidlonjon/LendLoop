import type { Metadata } from "next";
import { Suspense } from "react";
import { MyListings } from "@/components/MyListings";

export const metadata: Metadata = { title: "My listings" };

// MyListings reads ?new=1, which needs a Suspense boundary.
export default function Page() {
  return (
    <Suspense>
      <MyListings />
    </Suspense>
  );
}
