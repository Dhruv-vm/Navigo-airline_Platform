import { db } from "@/lib/db"
import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"

export async function POST(req: Request) {
  const blocked = await limit([["signup-ip", clientIp(req), LIMITS.signupIp, LIMITS.signupWindow]])
  if (blocked) return blocked
  try {
    const body = await req.json()
    const { name, email, phone, password } = body

    if (!email || !password || !name) {
      return NextResponse.json({ error: "Name, email, and password are required" }, { status: 400 })
    }

    if (String(password).length < 8) {
      return NextResponse.json({ error: "Use a password with at least 8 characters" }, { status: 400 })
    }

    const cleanEmail = email.trim().toLowerCase()

    // Check if user already exists
    const { data: existingUser } = await db
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .maybeSingle()

    if (existingUser) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const { error } = await db
      .from("users")
      .insert([
        {
          name: name.trim(),
          email: cleanEmail,
          phone: phone ? phone.trim() : null,
          password: hashedPassword,
        },
      ])

    if (error) {
      console.error("User registration DB error")
      return NextResponse.json({ error: "Failed to create user account" }, { status: 500 })
    }

    return NextResponse.json({
      message: "User created successfully"
    })

  } catch {
    console.error("Signup server error")
    return NextResponse.json({ error: "An unexpected error occurred during signup" }, { status: 500 })
  }
}