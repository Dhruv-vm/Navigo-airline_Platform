import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { db } from "@/lib/db"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"

export async function POST(req: Request) {
  const blocked = await limit([["reset-ip", clientIp(req), LIMITS.resetIp, LIMITS.resetWindow]])
  if (blocked) return blocked
  try {
    const { token, password } = await req.json()

    if (!token || !password) {
      return NextResponse.json(
        { error: "Token and password required" },
        { status: 400 }
      )
    }

    if (String(password).length < 8) {
      return NextResponse.json({ error: "Use a password with at least 8 characters" }, { status: 400 })
    }

    // Find user with token
    const { data: user, error } = await db
      .from("users")
      .select("id, reset_token_expiry")
      .eq("reset_token", token)
      .maybeSingle()

    if (error || !user) {
      return NextResponse.json(
        { error: "Invalid or expired reset token" },
        { status: 400 }
      )
    }

    if (user.reset_token_expiry && new Date(user.reset_token_expiry) < new Date()) {
      return NextResponse.json(
        { error: "Reset token has expired. Please request a new link." },
        { status: 400 }
      )
    }

    // 🔐 Hash new password
    const hashedPassword = await bcrypt.hash(password, 10)

    // ✅ Update password + remove token
    const { error: updateError } = await db
      .from("users")
      .update({
        password: hashedPassword,
        reset_token: null,
        reset_token_expiry: null,
      })
      .eq("id", user.id)

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update password" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: "Password reset successful",
    })

  } catch {
    return NextResponse.json(
      { error: "Server error" },
      { status: 500 }
    )
  }
}