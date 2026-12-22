import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import crypto from "crypto"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"
import { sendPasswordReset } from "@/lib/mail"

export async function POST(req: Request) {
  const blocked = await limit([["reset-ip", clientIp(req), LIMITS.resetIp, LIMITS.resetWindow]])
  if (blocked) return blocked
  try {
    const body = await req.json()
    const { email } = body

    if (!email) {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      )
    }

    const cleanEmail = email.trim().toLowerCase()

    // Check if user exists
    const { data: user, error: userError } = await db
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .maybeSingle()

    if (userError || !user) {
      // Prevent user enumeration: always return the same generic message
      return NextResponse.json({
        message: "If an account exists with this email, password reset instructions have been sent.",
      })
    }

    // Generate cryptographically secure reset token
    const token = crypto.randomBytes(32).toString("hex")

    // Token expiry (15 minutes)
    const expiry = new Date(Date.now() + 1000 * 60 * 15)

    // Save token in DB
    const { error: updateError } = await db
      .from("users")
      .update({
        reset_token: token,
        reset_token_expiry: expiry.toISOString(),
      })
      .eq("id", user.id)

    if (updateError) {
      console.error("DB update failed during password reset")
      return NextResponse.json(
        { error: "Failed to process password reset request" },
        { status: 500 }
      )
    }

    // The link goes only by email (lib/mail). Without a mail key, development prints it to the server log.
    await sendPasswordReset(cleanEmail, token)

    return NextResponse.json({
      message: "If an account exists with this email, password reset instructions have been sent.",
    })

  } catch {
    console.error("Forgot password error occurred")
    return NextResponse.json(
      { error: "Failed to process password reset request" },
      { status: 500 }
    )
  }
}