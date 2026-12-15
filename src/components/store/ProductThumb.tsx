import { Package } from "lucide-react";

export function ProductThumb({ image, name, className = "" }: { image: string | null; name: string; className?: string }) {
  if (!image) {
    return (
      <div className={`flex items-center justify-center bg-gray-100 ${className}`}>
        <Package className="h-10 w-10 text-gray-300" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt={name} className={`object-cover ${className}`} loading="lazy" />
  );
}
