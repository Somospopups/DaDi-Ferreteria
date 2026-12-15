"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { updateOrderStatusAction } from "@/lib/actions/admin";
import { ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/format";

export default function OrderStatusSelect({ orderId, current }: { orderId: number; current: string }) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState("");

  function change(next: string) {
    setValue(next);
    setMsg("");
    startTransition(async () => {
      const res = await updateOrderStatusAction(orderId, next);
      if (!res.ok) {
        setMsg(res.error ?? "Error");
        setValue(current);
        return;
      }
      setMsg("Estado actualizado ✓");
      router.refresh();
      window.setTimeout(() => setMsg(""), 2200);
    });
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <select
          value={value}
          disabled={pending}
          onChange={(e) => change(e.target.value)}
          className="input w-auto min-w-48 py-2.5 font-semibold"
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        {pending && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
      </div>
      {msg && <p className={`mt-1 text-xs font-semibold ${msg.includes("✓") ? "text-emerald-600" : "text-rose-600"}`}>{msg}</p>}
    </div>
  );
}
