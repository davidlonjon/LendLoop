import {
  Box,
  CookingPot,
  Drill,
  Hammer,
  Shovel,
  SprayCan,
  Tent,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@/convex/lib/model";
import { cn } from "@/lib/utils";

// Each category's tint and icon, in both themes. They stand in for a tool's
// photo until it has one.
const looks: Record<Category, { tint: string; icon: LucideIcon }> = {
  "Power tools": {
    tint: "bg-[#e7eef9] text-[#3d6fb6] dark:bg-[#1a2638] dark:text-[#8db3e8]",
    icon: Drill,
  },
  "Hand tools": {
    tint: "bg-[#efe9f8] text-[#6e4fb3] dark:bg-[#251e35] dark:text-[#b9a3ea]",
    icon: Hammer,
  },
  Garden: {
    tint: "bg-[#e4f3e9] text-[#2f7d4f] dark:bg-[#17301f] dark:text-[#7bc995]",
    icon: Shovel,
  },
  Kitchen: {
    tint: "bg-[#fbe8ec] text-[#b2445e] dark:bg-[#36191f] dark:text-[#ec9aac]",
    icon: CookingPot,
  },
  Camping: {
    tint: "bg-[#fcebdd] text-[#b5602a] dark:bg-[#3a2414] dark:text-[#eea775]",
    icon: Tent,
  },
  Cleaning: {
    tint: "bg-[#e1f3f5] text-[#23798a] dark:bg-[#163236] dark:text-[#7ccfdb]",
    icon: SprayCan,
  },
  Other: { tint: "bg-[#efefec] text-[#6b675f] dark:bg-[#262724] dark:text-[#a8a49b]", icon: Box },
};

/** A tool's picture: its category's tint and icon. */
export function ToolPhoto({
  category,
  className,
  iconClassName = "size-12",
}: {
  category: Category;
  className?: string;
  iconClassName?: string;
}) {
  const { tint, icon: Icon } = looks[category];
  return (
    <div className={cn("flex items-center justify-center", tint, className)}>
      <Icon className={iconClassName} strokeWidth={1.5} aria-hidden />
    </div>
  );
}
