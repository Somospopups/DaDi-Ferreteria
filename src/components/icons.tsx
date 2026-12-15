import {
  Blocks,
  Wrench,
  DoorOpen,
  LayoutGrid,
  PaintBucket,
  ShowerHead,
  Droplets,
  Zap,
  Truck,
  Package,
  type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  Blocks,
  Wrench,
  DoorOpen,
  LayoutGrid,
  PaintBucket,
  ShowerHead,
  Droplets,
  Zap,
  Truck,
  Package,
};

export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && MAP[name]) || Package;
  return <Icon className={className} />;
}
