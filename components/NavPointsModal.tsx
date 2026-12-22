"use client"

import Link from "next/link"
import { Modal } from "@/components/ui/kit"
import { pointsToDiscount, POINTS_PER_RUPEE } from "@/lib/navpoints"
import { inr } from "@/lib/flight-utils"

export default function NavPointsModal({ open, onClose, points }: { open: boolean; onClose: () => void; points: number }) {
  return (
    <Modal open={open} onClose={onClose} title="NavPoints" footer={<Link href="/" className="btn btn-primary">Book and use points</Link>}>
      <p className="num text-5xl font-extrabold text-accent">{points.toLocaleString("en-IN")}</p>
      <p className="mt-1 text-muted">worth {inr(pointsToDiscount(points))} off your next booking</p>
      <ul className="mt-6 space-y-3 text-[15px] leading-relaxed text-slate-300">
        <li>You earn 4% of every fare back as points, from 120 up to 600 per booking.</li>
        <li>{POINTS_PER_RUPEE} points take ₹1 off. Switch them on at the payment step.</li>
        <li>Points are kept in this browser, so they won&apos;t follow you to another device.</li>
      </ul>
    </Modal>
  )
}
