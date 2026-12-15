"use client";

import { useState } from "react";
import { Check, Plus, ShoppingCart } from "lucide-react";
import { addToCart, type CartItem } from "@/lib/cart";

export default function AddToCartButton({
  item,
  qty = 1,
  compact = false,
  className = "",
  label,
}: {
  item: Omit<CartItem, "qty">;
  qty?: number;
  compact?: boolean;
  className?: string;
  label?: string;
}) {
  const [added, setAdded] = useState(false);

  function handle() {
    addToCart(item, qty);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  }

  if (compact) {
    return (
      <button
        onClick={handle}
        aria-label={`Agregar ${item.name} al carrito`}
        title="Agregar al carrito"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
          added ? "bg-brand text-white" : "bg-orange text-ink hover:bg-orange-dark hover:text-white"
        } ${className}`}
      >
        {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <button onClick={handle} className={`btn-primary ${className}`}>
      {added ? (
        <>
          <Check className="h-4 w-4" /> ¡Agregado!
        </>
      ) : (
        <>
          <ShoppingCart className="h-4 w-4" /> {label ?? "Agregar al carrito"}
        </>
      )}
    </button>
  );
}
